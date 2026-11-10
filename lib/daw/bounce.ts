import * as Tone from "tone";
import type { EffectInstance, Track } from "./tracks";
import type { EffectProcessor } from "./effects/effect";
import { getEffectDefinition } from "./effects/registry";
import { REGION_FADE_SECONDS } from "./regions";
import { MIN_VOLUME_DB } from "./timeline";

/**
 * How much is rendered past the last region, to catch effect tails. It covers
 * the longest reverb, and the silence after the real tail is trimmed off.
 */
const MAX_TAIL_SECONDS = 20;
/** Below what 16-bit audio can represent, so trimming it loses nothing. */
const SILENCE_LEVEL = 10 ** (-96 / 20);

/** Where the last region ends, in seconds. Zero for a song with no audio. */
export const getSongEnd = (tracks: Track[]) =>
    Math.max(
        0,
        ...tracks.flatMap(({ regions }) =>
            regions.map(({ startTime, duration }) => startTime + duration)
        )
    );

const isSilent = (track: Track, isAnyTrackSoloed: boolean) =>
    track.muted ||
    track.volume <= MIN_VOLUME_DB ||
    (isAnyTrackSoloed && !track.isMaster && !track.soloed);

interface OfflineGraph {
    nodes: Tone.ToneAudioNode[];
    processors: EffectProcessor[];
}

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
    getBuffer: (audioId: string) => AudioBuffer | undefined
): OfflineGraph => {
    const graph: OfflineGraph = { nodes: [], processors: [] };
    const master = tracks.find(({ isMaster }) => isMaster) as Track;
    const isAnyTrackSoloed = tracks.some(
        ({ isMaster, soloed }) => !isMaster && soloed
    );
    const masterInput = new Tone.Gain();
    const masterFader = new Tone.Volume(
        isSilent(master, false) ? -Infinity : master.volume
    ).toDestination();

    graph.nodes.push(masterInput, masterFader);
    connectChain(graph, masterInput, master.effects, masterFader);

    for (const track of tracks) {
        if (track.isMaster || isSilent(track, isAnyTrackSoloed)) {
            continue;
        }

        const input = new Tone.Gain();
        // The same node as live playback, so mono audio is panned identically.
        const fader = new Tone.Channel({
            channelCount: 2,
            volume: track.volume,
            pan: track.pan,
        }).connect(masterInput);

        graph.nodes.push(input, fader);
        connectChain(graph, input, track.effects, fader);

        for (const region of track.regions) {
            const buffer = getBuffer(region.audioId);

            if (!buffer) {
                continue;
            }

            const player = new Tone.Player({
                url: buffer,
                fadeIn: REGION_FADE_SECONDS,
                fadeOut: REGION_FADE_SECONDS,
            }).connect(input);

            player.start(region.startTime, region.audioOffset, region.duration);
            graph.nodes.push(player);
        }
    }

    return graph;
};

/** Cuts the silence after the last sound, but never ends before the song. */
const trimTail = (audio: AudioBuffer, songEnd: number) => {
    const channels = Array.from({ length: audio.numberOfChannels }, (_, i) =>
        audio.getChannelData(i)
    );
    const minLength = Math.min(
        Math.ceil(songEnd * audio.sampleRate),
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

/**
 * Renders the whole song from the start, as live playback would sound, plus
 * its effect tails. Resolves with null when there's no audio to render.
 */
export const renderSong = async (
    tracks: Track[],
    getBuffer: (audioId: string) => AudioBuffer | undefined,
    sampleRate: number
): Promise<AudioBuffer | null> => {
    const songEnd = getSongEnd(tracks);

    if (songEnd === 0) {
        return null;
    }

    const offline = new Tone.OfflineContext(
        2,
        songEnd + MAX_TAIL_SECONDS,
        sampleRate
    );
    const live = Tone.getContext();
    let graph: OfflineGraph;

    // Effects create their nodes in Tone's current context. Switching it only
    // for this synchronous build means live playback never sees the switch.
    Tone.setContext(offline);

    try {
        graph = buildGraph(tracks, getBuffer);
    } finally {
        Tone.setContext(live);
    }

    try {
        await Promise.all(graph.processors.map(({ ready }) => ready));

        const rendered = await offline.render();

        return trimTail(rendered.get() as AudioBuffer, songEnd);
    } finally {
        graph.processors.forEach((processor) => processor.dispose());
        graph.nodes.forEach((node) => node.dispose());
        offline.dispose();
    }
};
