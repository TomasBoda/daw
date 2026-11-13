import * as Tone from "tone";
import {
    MAX_TAIL_SECONDS,
    MIN_VOLUME_DB,
    MP3_BITRATES,
    WAV_BIT_DEPTHS,
} from "../constants";
import type { AudioFormat } from "./audioEncoding";
import {
    getOutputPath,
    getSoloedOutIds,
    type AudioRegion,
    type EffectInstance,
    type Track,
} from "./tracks";
import type { EffectProcessor } from "./effects/effect";
import { getEffectDefinition } from "./effects/registry";
import type { InstrumentProcessor } from "./instruments/instrument";
import { getInstrumentDefinition } from "./instruments/registry";
import { getNoteTime, isNoteInRegion } from "./midi";
import type { AudioSource } from "./streaming/audioSource";
import { RegionRun, type StreamContext } from "./streaming/regionStreamer";
import { getSecondsPerBeat } from "./timeline";

/**
 * How much audio a bounce reads at a time. It pauses rendering at each step to
 * read the next, so a long song never has to be in memory all at once.
 */
const READ_STEP_SECONDS = 5;
/** The frames Web Audio renders at a time, which pauses are rounded up to. */
const RENDER_QUANTUM = 128;

/** Below what 16-bit audio can represent, so trimming it loses nothing. */
const SILENCE_LEVEL = 10 ** (-96 / 20);

export type WavBitDepth = (typeof WAV_BIT_DEPTHS)[number];
export type Mp3Bitrate = (typeof MP3_BITRATES)[number];
export type BounceRange = "song" | "loop";

export interface BounceSettings {
    range: BounceRange;
    format: AudioFormat;
    /** 32 is floating point, which can't clip. */
    wavBitDepth: WavBitDepth;
    mp3Bitrate: Mp3Bitrate;
    sampleRate: number;
    /** Keeps rendering after the end until effect tails fade out. */
    includeTail: boolean;
    /** Scales the bounce so its loudest peak sits at `NORMALIZE_PEAK_DB`. */
    normalize: boolean;
}

/** The part of the timeline a bounce covers, in seconds. */
export interface RenderSpan {
    start: number;
    end: number;
}

/** Where the last region ends, in seconds. Zero for a song with no audio. */
export const getSongEnd = (tracks: Track[]) =>
    Math.max(
        0,
        ...tracks.flatMap(({ regions }) =>
            regions.map(({ startTime, duration }) => startTime + duration)
        )
    );

const isSilent = (track: Track, tracks: Track[]) =>
    track.muted ||
    track.volume <= MIN_VOLUME_DB ||
    getSoloedOutIds(tracks).has(track.id);

/** Whether any of a track reaches the master: it, and every bus on its way. */
const isHeard = (track: Track, tracks: Track[]) =>
    !isSilent(track, tracks) &&
    getOutputPath(track, tracks).every(
        (bus) => bus.isMaster || !isSilent(bus, tracks)
    );

interface OfflineGraph {
    nodes: Tone.ToneAudioNode[];
    processors: (EffectProcessor | InstrumentProcessor)[];
    runs: RegionRun[];
}

/**
 * Builds an instrument track's instrument and schedules every note the span
 * hears, cut at the regions' and span's ends as live playback cuts them.
 */
const playInstrument = (
    graph: OfflineGraph,
    track: Track,
    input: Tone.ToneAudioNode,
    { start, end }: RenderSpan,
    bpm: number
) => {
    if (!track.instrument) {
        return;
    }

    const processor = getInstrumentDefinition(
        track.instrument.type
    ).createProcessor(track.instrument.values);
    const secondsPerBeat = getSecondsPerBeat(bpm);
    const notes = track.regions.flatMap((region) =>
        region.kind === "midi"
            ? region.notes
                  .filter((note) => isNoteInRegion(region, note, bpm))
                  .map((note) => {
                      const time = getNoteTime(region, note, bpm);

                      return {
                          note,
                          time,
                          end: Math.min(
                              time + note.duration * secondsPerBeat,
                              region.startTime + region.duration,
                              end
                          ),
                      };
                  })
                  .filter(({ time }) => time >= start && time < end)
            : []
    );

    processor.output.connect(input);
    graph.processors.push(processor);

    // In order, so the voices are handed out as they would be live.
    notes
        .sort((a, b) => a.time - b.time)
        .forEach(({ note, time, end: noteEnd }) =>
            processor.play(
                note.pitch,
                time - start,
                noteEnd - time,
                note.velocity
            )
        );
};

/** Wires `input` through the effects that aren't bypassed, then to `output`. */
const connectChain = (
    graph: OfflineGraph,
    input: Tone.ToneAudioNode,
    effects: EffectInstance[],
    output: Tone.ToneAudioNode
) => {
    const last = effects
        .filter(({ bypassed }) => !bypassed)
        .reduce((previous, { type, values }) => {
            const processor = getEffectDefinition(type).createProcessor(values);

            graph.processors.push(processor);
            previous.connect(processor.input);

            return processor.output;
        }, input);

    last.connect(output);
};

/**
 * Mirrors the live signal path in the current context. Tracks that wouldn't
 * be heard are left out instead of being silenced.
 */
const buildGraph = (
    tracks: Track[],
    getSource: (region: AudioRegion) => AudioSource | undefined,
    context: StreamContext,
    span: RenderSpan,
    bpm: number
): OfflineGraph => {
    const { start, end } = span;
    const graph: OfflineGraph = { nodes: [], processors: [], runs: [] };
    const master = tracks.find(({ isMaster }) => isMaster) as Track;
    const masterInput = new Tone.Gain();
    const masterFader = new Tone.Volume(
        isSilent(master, tracks) ? -Infinity : master.volume
    ).toDestination();
    /** Each track's input and fader, the master's apart. */
    const channels = new Map<
        string,
        { input: Tone.Gain; fader: Tone.Channel }
    >();

    graph.nodes.push(masterInput, masterFader);
    connectChain(graph, masterInput, master.effects, masterFader);

    // Every channel first, as a track's bus can come after it in the list.
    for (const track of tracks) {
        if (track.isMaster || !isHeard(track, tracks)) {
            continue;
        }

        const input = new Tone.Gain();
        // The same node as live playback, so mono audio is panned identically.
        const fader = new Tone.Channel({
            channelCount: 2,
            volume: track.volume,
            pan: track.pan,
        });

        channels.set(track.id, { input, fader });
        graph.nodes.push(input, fader);
        connectChain(graph, input, track.effects, fader);
    }

    for (const track of tracks) {
        const channel = channels.get(track.id);

        if (!channel) {
            continue;
        }

        const { input, fader } = channel;

        // Into its bus, which is heard too, or else the master.
        fader.connect(channels.get(track.outputId ?? "")?.input ?? masterInput);
        playInstrument(graph, track, input, span, bpm);

        for (const region of track.regions) {
            if (region.kind !== "audio") {
                continue;
            }

            const source = getSource(region);
            const regionEnd = region.startTime + region.duration;

            if (!source || regionEnd <= start || region.startTime >= end) {
                continue;
            }

            // Regions are cut at the span's edges, like a loop's, and the
            // fades keep those cuts from clicking.
            const skipped = Math.max(start - region.startTime, 0);
            const playStart = region.startTime + skipped;

            graph.runs.push(
                new RegionRun(context, {
                    source,
                    destination: input,
                    when: playStart - start,
                    start: region.offset + skipped,
                    end:
                        region.offset +
                        Math.min(regionEnd, end) -
                        region.startTime,
                })
            );
        }
    }

    return graph;
};

/** Cuts the silence after the last sound, but never ends before the span. */
const trimTail = (audio: AudioBuffer, minSeconds: number) => {
    const channels = Array.from({ length: audio.numberOfChannels }, (_, i) =>
        audio.getChannelData(i)
    );
    const minLength = Math.min(
        Math.ceil(minSeconds * audio.sampleRate),
        audio.length
    );
    let length = audio.length;

    while (
        length > minLength &&
        channels.every(
            (samples) => Math.abs(samples[length - 1]) < SILENCE_LEVEL
        )
    ) {
        length--;
    }

    const trimmed = new AudioBuffer({
        length,
        numberOfChannels: audio.numberOfChannels,
        sampleRate: audio.sampleRate,
    });

    channels.forEach((samples, i) =>
        trimmed.copyToChannel(samples.subarray(0, length), i)
    );

    return trimmed;
};

/** Scales the audio in place so its loudest sample reaches `peakDb`. */
export const normalizeAudio = (audio: AudioBuffer, peakDb: number) => {
    const channels = Array.from({ length: audio.numberOfChannels }, (_, i) =>
        audio.getChannelData(i)
    );
    const peak = channels.reduce(
        (loudest, samples) =>
            samples.reduce(
                (max, sample) => Math.max(max, Math.abs(sample)),
                loudest
            ),
        0
    );

    if (peak === 0) {
        return;
    }

    const gain = 10 ** (peakDb / 20) / peak;

    channels.forEach((samples) => {
        for (let i = 0; i < samples.length; i++) {
            samples[i] *= gain;
        }
    });
};

interface RenderOptions {
    span: RenderSpan;
    /** Places the notes, which are measured in beats. */
    bpm: number;
    sampleRate: number;
    includeTail: boolean;
}

/**
 * Renders a span of the song as live playback would sound, optionally with its
 * effect tails. Resolves with null when the span holds no time to render.
 */
export const renderSong = async (
    tracks: Track[],
    getSource: (region: AudioRegion) => AudioSource | undefined,
    { span, sampleRate, includeTail, bpm }: RenderOptions
): Promise<AudioBuffer | null> => {
    const spanSeconds = span.end - span.start;

    if (spanSeconds <= 0) {
        return null;
    }

    const renderSeconds = spanSeconds + (includeTail ? MAX_TAIL_SECONDS : 0);
    // A plain context rather than Tone's own, which has no `suspend`, so
    // rendering can pause while the next audio is read.
    const raw = new OfflineAudioContext(
        2,
        Math.floor(renderSeconds * sampleRate),
        sampleRate
    );
    const offline = new Tone.OfflineContext(raw);
    const live = Tone.getContext();
    let graph: OfflineGraph;

    // Effects create their nodes in Tone's current context. Switching it only
    // for this synchronous build means live playback never sees the switch.
    Tone.setContext(offline);

    try {
        graph = buildGraph(tracks, getSource, raw, span, bpm);
    } finally {
        Tone.setContext(live);
    }

    try {
        await Promise.all(graph.processors.map(({ ready }) => ready));

        const readUntil = (time: number) =>
            Promise.all(graph.runs.map((run) => run.schedule(time)));
        let failure: unknown = null;

        await readUntil(READ_STEP_SECONDS * 2);

        // Each pause reads the audio due a step after the next one, so every
        // block starts well after rendering has reached it.
        for (
            let time = READ_STEP_SECONDS;
            // Pauses fall on render quanta, and one past the end is refused.
            Math.ceil((time * sampleRate) / RENDER_QUANTUM) * RENDER_QUANTUM <
            raw.length;
            time += READ_STEP_SECONDS
        ) {
            raw.suspend(time)
                .then(() => readUntil(time + READ_STEP_SECONDS * 2))
                .catch((error: unknown) => {
                    failure ??= error;
                })
                .finally(() =>
                    raw.resume().catch((error: unknown) => {
                        failure ??= error;
                    })
                );
        }

        const rendered = (await offline.render()).get() as AudioBuffer;

        if (failure) {
            throw failure;
        }

        return includeTail ? trimTail(rendered, spanSeconds) : rendered;
    } finally {
        graph.processors.forEach((processor) => processor.dispose());
        graph.nodes.forEach((node) => node.dispose());
        offline.dispose();
    }
};
