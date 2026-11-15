import * as Tone from "tone";
import { DEFAULT_BPM, MASTER_TRACK_ID, MIN_VOLUME_DB } from "../constants";
import type { EffectProcessor } from "./effects/effect";
import { getEffectDefinition } from "./effects/registry";
import type {
    InstrumentDefinition,
    InstrumentProcessor,
} from "./instruments/instrument";
import { getInstrumentDefinition } from "./instruments/registry";
import { renderSong } from "./bounce";
import { LibraryPreview } from "./library/preview";
import { Metronome } from "./metronome";
import { DEFAULT_VELOCITY } from "./midi";
import { NoteScheduler, type NoteSource } from "./noteScheduler";
import { pruneAudioCache } from "./streaming/audioCache";
import {
    clearBlockCache,
    getFirstBlock,
    type AudioSource,
} from "./streaming/audioSource";
import {
    prepareAudio,
    prepareStretchedAudio,
    type PreparedAudio,
} from "./streaming/prepareAudio";
import {
    RegionStreamer,
    type StreamContext,
    type StreamVoice,
} from "./streaming/regionStreamer";
import type { Loop, TimeSignature } from "./timeline";
import { getWaveformColumns, readWaveformPeaks } from "./waveform";
import {
    createId,
    getSoloedOutIds,
    type AudioRegion,
    type EffectInstance,
    type InstrumentInstance,
    type MidiRegion,
    type Track,
} from "./tracks";

export type TransportState = "stopped" | "playing" | "paused";

/** Audio an import added, or found already in the song. */
export interface ImportedAudio {
    audioId: string;
    duration: number;
}

const hashBytes = async (bytes: ArrayBuffer) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");

interface ActiveEffect {
    processor: EffectProcessor;
    values: EffectInstance["values"];
}

interface ActiveInstrument {
    id: string;
    processor: InstrumentProcessor;
    values: InstrumentInstance["values"];
}

/**
 * A track's signal path: regions, the instrument, or the tracks routed to a
 * bus -> input -> effects -> channel (fader) -> its output bus's input.
 */
interface TrackChannel {
    /** Where a bus takes in the channels of the tracks routed to it. */
    input: Tone.Gain;
    /** An instrument track's instrument, feeding `input`. */
    instrument: ActiveInstrument | null;
    /** An instrument track's regions, which the note scheduler reads. */
    midiRegions: MidiRegion[];
    effects: Map<string, ActiveEffect>;
    /** The non-bypassed effects as currently wired, in order. */
    wiredChain: string;
    /** A plain Volume on the master, which has no pan. */
    channel: Tone.Channel | Tone.Volume;
    /**
     * The bus whose input the channel is wired to. Null until it is wired,
     * and always on the master, which plays to the speakers.
     */
    outputId: string | null;
    /** The dB value last sent to the channel, including mute and solo. */
    volume: number;
    /** The pan last sent to the channel. */
    pan: number;
    /** Taps the signal after the fader, so it reflects what is really heard. */
    meter: Tone.Analyser;
    /** The peak last reported in dB, and when it was read. */
    level: number;
    levelReadAt: number;
}

interface RegionVoice extends StreamVoice {
    trackId: string;
    /** Which audio the region plays, from `getStretchKey`. */
    sourceKey: string;
}

type StretchedAudio = Pick<AudioRegion, "audioId" | "stretch">;

const getStretchKey = ({ audioId, stretch }: StretchedAudio) =>
    `${audioId}@${stretch}`;

type Listener = () => void;

/** Gives Web Audio time to schedule every region on the same sample. */
const START_DELAY = 0.05;
/**
 * How far ahead regions are queued and their audio read from disk: this much
 * at first, so starting or moving the playhead reads little at once...
 */
const MIN_REGION_QUEUE_AHEAD = 1.5;
/**
 * ...growing to this much as playback carries on. Queued audio plays even
 * while the page is busy, so a long lead rides out a stalled page, as when it
 * redraws a large song. Each pass can still be cut short, so edits are heard
 * at once.
 */
const MAX_REGION_QUEUE_AHEAD = 5;
/** Audio read before playback starts, so the first moments aren't missed. */
const PRELOAD_SECONDS = 0.25;
/** Playback waits at most this long for its first audio to be read. */
const PRELOAD_TIMEOUT_MS = 1500;
/** How long after a project opens unused cached audio is cleaned up. */
const PRUNE_DELAY_MS = 10_000;
const VOLUME_RAMP = 0.02;
/** Long enough to see every sample between two animation frames. */
const METER_SAMPLES = 1024;
const METER_FALL_DB_PER_SECOND = 30;
const QUEUE_INTERVAL = 0.025;
/** How long a note plays when the piano roll auditions it. */
const AUDITION_SECONDS = 0.3;
const AUDITION_DELAY = 0.01;

/**
 * Owns all Tone.js objects: one channel and effect chain per track, and the
 * streaming of each region's audio. Every track feeds its output bus's chain,
 * and so in the end the master's. React holds the song state and pushes it here with `syncTracks`. The
 * transport lives here so the playhead can update every frame without
 * re-rendering the whole app.
 */
export class DawEngine {
    /**
     * Each audio's samples, read a block at a time from the disk cache as it
     * plays, so a long song never has to fit in memory.
     */
    private sources = new Map<string, AudioSource>();
    /** Each audio's entry in the disk cache, or null if it's in memory. */
    private cacheKeys = new Map<string, string | null>();
    /**
     * Stretched copies of the audio, by `getStretchKey`. Each is rendered
     * before any region refers to it, so playback never waits for one.
     */
    private stretchedSources = new Map<string, AudioSource>();
    private pendingStretches = new Map<string, Promise<void>>();
    /**
     * The original files, which is what a saved project contains: the
     * project folder's file, or else a copy in the disk cache (or memory).
     */
    private audioFiles = new Map<string, File>();
    /** Each import by its content, so the same audio is only kept once. */
    private importsByHash = new Map<string, Promise<ImportedAudio>>();
    /** Content hashes, worked out only when an import of the same size comes. */
    private audioHashes = new Map<string, Promise<string>>();
    private waveforms = new Map<string, string>();
    /** How loud each column of a waveform is, read from it when first asked. */
    private waveformPeaks = new Map<string, Float32Array>();
    /** Each region's loudest point. A changed region is a new object. */
    private regionPeaks = new WeakMap<AudioRegion, number>();
    private channels = new Map<string, TrackChannel>();
    private regionVoices = new Map<string, RegionVoice>();
    private streamer = new RegionStreamer(
        () => Tone.getContext().rawContext as unknown as StreamContext
    );
    /**
     * Whether regions are being streamed: playing, and past waiting for the
     * first audio to be read.
     */
    private isStreaming = false;
    /** The audio time playback last started or moved at, for the lead. */
    private streamStartedAt = 0;
    /** Counts starts, so a start still reading audio can tell it's stale. */
    private startCount = 0;
    private pruneTimer: ReturnType<typeof setTimeout> | null = null;
    private position = 0;
    /** Where Stop returns to: the last position the user moved the playhead to. */
    private returnPosition = 0;
    private timelineSeconds = 0;
    private loop: Loop | null = null;
    /**
     * The loop currently being followed. The transport itself keeps counting
     * past the loop's end, and `wrapPosition` folds that back into the loop.
     */
    private activeLoop: Loop | null = null;
    private queueTimer: number | null = null;
    private metronome = new Metronome();
    private notes = new NoteScheduler();
    /** Starting the audio context for a live note, while it's under way. */
    private starting: Promise<void> | null = null;
    /** Notes are placed in beats, so playing them needs the tempo. */
    private bpm = DEFAULT_BPM;
    /** Survives `unload`, as a preview has nothing to do with the song. */
    private preview = new LibraryPreview();
    private transportState: TransportState = "stopped";
    private frame: number | null = null;
    private positionListeners = new Set<Listener>();
    private transportStateListeners = new Set<Listener>();

    /**
     * Decodes a local file, unless the song already has the same audio, as
     * when a file or library sound is added twice. Either way one copy plays,
     * and a saved project holds one file.
     */
    async importAudio(file: File): Promise<ImportedAudio> {
        const hash = await hashBytes(await file.arrayBuffer());

        for (;;) {
            const known = this.importsByHash.get(hash);

            if (!known) {
                break;
            }

            const found = await known.catch(() => null);

            // Audio released since, or an import that failed, doesn't count.
            if (found && this.sources.has(found.audioId)) {
                return found;
            }

            if (this.importsByHash.get(hash) === known) {
                this.importsByHash.delete(hash);
            }
        }

        // Registered before any await, so a second import of the same audio
        // made meanwhile waits for this one rather than decoding it again.
        const imported = this.addImport(file, hash);

        this.importsByHash.set(hash, imported);

        return imported;
    }

    private async addImport(file: File, hash: string): Promise<ImportedAudio> {
        const existing = await this.findAudio(file.size, hash);

        if (existing) {
            return existing;
        }

        const audioId = createId("audio");
        const audio = await this.prepare(file, false);

        this.storeAudio(audioId, audio);
        this.audioHashes.set(audioId, Promise.resolve(hash));

        return { audioId, duration: audio.source.duration };
    }

    /** Opened audio is only read and hashed when an import is its size. */
    private async findAudio(size: number, hash: string) {
        for (const [audioId, file] of this.audioFiles) {
            if (file.size !== size) {
                continue;
            }

            let known = this.audioHashes.get(audioId);

            if (!known) {
                known = file.arrayBuffer().then(hashBytes);
                this.audioHashes.set(audioId, known);
            }

            const source = this.sources.get(audioId);

            if (source && (await known.catch(() => null)) === hash) {
                return { audioId, duration: source.duration };
            }
        }

        return null;
    }

    /**
     * Keeps the project folder's copy of the audio instead of the one in the
     * cache or memory, which frees that memory, as the folder's file never
     * changes.
     */
    setAudioFile(audioId: string, file: File) {
        if (this.audioFiles.has(audioId)) {
            this.audioFiles.set(audioId, file);
        }
    }

    /** Forgets audio the song no longer uses, whose file has been deleted. */
    releaseAudio(audioIds: Iterable<string>) {
        for (const audioId of audioIds) {
            this.sources.delete(audioId);
            this.cacheKeys.delete(audioId);
            this.audioFiles.delete(audioId);
            this.audioHashes.delete(audioId);
            this.waveforms.delete(audioId);
            this.waveformPeaks.delete(audioId);

            for (const key of this.stretchedSources.keys()) {
                if (key.startsWith(`${audioId}@`)) {
                    this.stretchedSources.delete(key);
                }
            }
        }
    }

    /**
     * Renders the stretched audio a region needs before it can play, unless
     * it exists already. Copies, pastes and splits share their region's.
     */
    prepareStretch(audio: StretchedAudio) {
        const key = getStretchKey(audio);

        if (audio.stretch === 1 || this.stretchedSources.has(key)) {
            return Promise.resolve();
        }

        let pending = this.pendingStretches.get(key);

        if (!pending) {
            const source = this.sources.get(audio.audioId);

            if (!source) {
                return Promise.reject(new Error("The audio isn't loaded"));
            }

            pending = prepareStretchedAudio(
                { source, cacheKey: this.cacheKeys.get(audio.audioId) ?? null },
                audio.stretch
            )
                .then((stretched) => {
                    // Unless the audio was released meanwhile.
                    if (this.sources.get(audio.audioId) === source) {
                        this.stretchedSources.set(key, stretched);
                    }
                })
                .finally(() => this.pendingStretches.delete(key));
            this.pendingStretches.set(key, pending);
        }

        return pending;
    }

    /**
     * Clears the whole song and keeps only these files, with the stretched
     * audio its regions need. Preparing the audio comes first, so a damaged
     * file leaves the current song playing untouched. Once `signal` aborts,
     * it throws instead of replacing anything.
     */
    async replaceAudio(
        files: Map<string, File>,
        {
            signal,
            stretched = [],
            isOwned = false,
            onProgress,
        }: {
            signal?: AbortSignal;
            stretched?: StretchedAudio[];
            /**
             * Whether the files are the project folder's own, which never
             * change, so they needn't be copied.
             */
            isOwned?: boolean;
            /** Receives how many of the files are ready so far. */
            onProgress?: (prepared: number, total: number) => void;
        } = {}
    ) {
        // Everything is scheduled by hand, so Tone's scheduling lookahead would
        // only make the transport report a position ahead of what is audible.
        Tone.getContext().lookAhead = 0;

        let preparedCount = 0;
        const prepared = new Map(
            await Promise.all(
                [...files].map(async ([audioId, file]) => {
                    const audio = await this.prepare(file, isOwned);

                    preparedCount++;
                    onProgress?.(preparedCount, files.size);

                    return [audioId, audio] as const;
                })
            )
        );
        const needed = new Map(
            stretched
                .filter(({ stretch }) => stretch !== 1)
                .map((audio) => [getStretchKey(audio), audio])
        );
        const rendered = await Promise.all(
            [...needed].map(async ([key, { audioId, stretch }]) => {
                const audio = prepared.get(audioId);

                if (!audio) {
                    throw new Error(`No audio to stretch for ${key}`);
                }

                return [
                    key,
                    await prepareStretchedAudio(audio, stretch),
                ] as const;
            })
        );

        // A song that loaded meanwhile must not lose its audio to this one.
        signal?.throwIfAborted();
        this.unload();
        prepared.forEach((audio, audioId) => {
            this.storeAudio(audioId, audio);
        });
        rendered.forEach(([key, source]) => {
            this.stretchedSources.set(key, source);
        });
        this.schedulePrune();
    }

    unload() {
        this.haltTransport();
        this.regionVoices.clear();
        this.channels.forEach(
            ({ input, instrument, effects, channel, meter }) => {
                instrument?.processor.dispose();
                effects.forEach(({ processor }) => processor.dispose());
                input.dispose();
                channel.dispose();
                meter.dispose();
            }
        );
        this.channels.clear();
        this.metronome.dispose();
        this.sources.clear();
        this.cacheKeys.clear();
        this.stretchedSources.clear();
        this.audioFiles.clear();
        this.importsByHash.clear();
        this.audioHashes.clear();
        this.waveforms.clear();
        this.waveformPeaks.clear();
        clearBlockCache();
        this.returnPosition = 0;
        this.moveTransport(0);
        this.setTransportState("stopped");
    }

    syncTracks(tracks: Track[], timelineSeconds: number) {
        this.timelineSeconds = timelineSeconds;
        this.removeDeletedRegions(tracks);
        this.removeDeletedChannels(tracks);

        // Every channel exists before any is routed, as a track's bus can
        // come after it in the list.
        for (const track of tracks) {
            this.getChannel(track.id);
        }

        const soloedOut = getSoloedOutIds(tracks);

        for (const track of tracks) {
            const trackChannel = this.getChannel(track.id);

            this.syncOutput(trackChannel, track);

            // Tone.Channel's own `mute` stores its state in the volume param,
            // so moving a fader on a muted channel would unmute it. Its solo
            // would silence the buses a soloed track plays through.
            const silent =
                track.muted ||
                track.volume <= MIN_VOLUME_DB ||
                soloedOut.has(track.id);
            const volume = silent ? -Infinity : track.volume;

            if (trackChannel.volume !== volume) {
                trackChannel.channel.volume.rampTo(volume, VOLUME_RAMP);
                trackChannel.volume = volume;
            }

            if (trackChannel.channel instanceof Tone.Channel) {
                if (trackChannel.pan !== track.pan) {
                    trackChannel.channel.pan.linearRampTo(
                        track.pan,
                        VOLUME_RAMP
                    );
                    trackChannel.pan = track.pan;
                }
            }

            this.syncInstrument(trackChannel, track.instrument);
            this.syncEffects(trackChannel, track.effects);

            trackChannel.midiRegions = [];

            for (const region of track.regions) {
                if (region.kind === "audio") {
                    this.syncRegion(region, track.id, trackChannel.input);
                } else {
                    trackChannel.midiRegions.push(region);
                }
            }
        }

        // Dragging the last region back can shrink the timeline under the playhead.
        if (this.position > this.timelineSeconds) {
            this.seek(this.timelineSeconds);
        }
    }

    setLoop(loop: Loop | null) {
        if (this.transportState !== "playing") {
            this.loop = loop;

            return;
        }

        // Carry on from the same spot without interrupting the audio.
        const transport = Tone.getTransport();
        const position = this.wrapPosition(transport.seconds);
        const now = Tone.now();

        this.loop = loop;
        transport.seconds = position;
        this.armLoop(position);
        this.metronome.arm(position, now);
        this.rearmNotes(position, now);

        if (this.isStreaming) {
            const when = now + START_DELAY;

            this.streamer.cutAll(when);
            this.streamer.arm(this.wrapPosition(position + START_DELAY), when);
            this.queueRegions();
        }
    }

    /**
     * Only the click and notes need to know the tempo. Regions are placed in
     * seconds and the Transport just counts seconds, so audio carries on
     * unchanged.
     */
    setBpm(bpm: number) {
        this.metronome.setBpm(bpm);
        this.bpm = bpm;

        if (this.transportState === "playing") {
            const position = this.wrapPosition(Tone.getTransport().seconds);
            const now = Tone.now();

            this.metronome.arm(position, now);
            this.rearmNotes(position, now);
        }
    }

    /** Only the click counts in bars, so only it is lined up again. */
    setSignature(signature: TimeSignature) {
        this.metronome.setSignature(signature);

        if (this.transportState === "playing") {
            this.metronome.arm(
                this.wrapPosition(Tone.getTransport().seconds),
                Tone.now()
            );
        }
    }

    /**
     * Plays one note on a track's instrument through its channel, as the
     * piano roll does when a note is drawn or picked.
     */
    auditionNote = async (trackId: string, pitch: number) => {
        await Tone.start();

        const processor = this.channels.get(trackId)?.instrument?.processor;

        processor?.play(
            pitch,
            Tone.now() + AUDITION_DELAY,
            AUDITION_SECONDS,
            DEFAULT_VELOCITY
        );
    };

    /**
     * Holds a note on a track's instrument until `stopNote`, as a key played
     * live does. The first press may have to start the audio context first.
     */
    startNote = (trackId: string, pitch: number, velocity: number) =>
        this.whenRunning(() =>
            this.channels
                .get(trackId)
                ?.instrument?.processor.noteOn(pitch, Tone.now(), velocity)
        );

    stopNote = (trackId: string, pitch: number) =>
        this.whenRunning(() =>
            this.channels
                .get(trackId)
                ?.instrument?.processor.noteOff(pitch, Tone.now())
        );

    /**
     * Runs `play` now if audio is running, or once it starts. Starting is
     * shared, so a key released before it starts still stops after it began.
     */
    private whenRunning(play: () => void) {
        if (Tone.getContext().state === "running" && !this.starting) {
            play();

            return;
        }

        this.starting ??= Tone.start().finally(() => {
            this.starting = null;
        });
        this.starting.then(play, (error: unknown) =>
            console.warn("Couldn't start audio", error)
        );
    }

    setMetronomeEnabled(isEnabled: boolean) {
        this.metronome.setEnabled(isEnabled);
    }

    /** Starts playback, always from the loop's start when there is a loop. */
    play = () => {
        if (this.loop && this.transportState !== "playing") {
            this.returnPosition = this.loop.start;
            this.moveTransport(this.loop.start);
        }

        return this.resume();
    };

    /** Starts playback from wherever the playhead is, even with a loop. */
    resume = async () => {
        if (this.transportState === "playing" || this.channels.size === 0) {
            return;
        }

        this.setTransportState("playing");
        await Tone.start();

        // The user may have stopped again while the context was resuming.
        if (this.getTransportState() === "playing") {
            await this.startTransport();
        }
    };

    pause = () => {
        if (this.transportState !== "playing") {
            return;
        }

        this.haltTransport();
        this.setPosition(Tone.getTransport().seconds);
        this.setTransportState("paused");
    };

    stop = () => {
        this.haltTransport();
        this.moveTransport(this.returnPosition);
        this.setTransportState("stopped");
    };

    reset = () => {
        this.haltTransport();
        this.returnPosition = 0;
        this.moveTransport(0);
        this.setTransportState("stopped");
    };

    seek = (seconds: number) => {
        const position = Math.min(Math.max(seconds, 0), this.timelineSeconds);
        const isPlaying = this.transportState === "playing";

        this.returnPosition = position;

        if (isPlaying) {
            this.haltTransport();
        }

        this.moveTransport(position);

        if (isPlaying) {
            this.startTransport();
        }
    };

    subscribePosition = (listener: Listener) => {
        this.positionListeners.add(listener);

        return () => {
            this.positionListeners.delete(listener);
        };
    };

    getPosition = () => this.position;

    subscribeTransportState = (listener: Listener) => {
        this.transportStateListeners.add(listener);

        return () => {
            this.transportStateListeners.delete(listener);
        };
    };

    getTransportState = () => this.transportState;

    getWaveform = (audioId: string) => this.waveforms.get(audioId);

    /**
     * The loudest point of the part of its audio a region shows, from 0 to 1
     * at full scale, or 0 while its waveform isn't there yet.
     */
    getRegionPeak = (region: AudioRegion) => {
        const known = this.regionPeaks.get(region);

        if (known !== undefined) {
            return known;
        }

        const waveform = this.waveforms.get(region.audioId);

        if (!waveform) {
            return 0;
        }

        let peaks = this.waveformPeaks.get(region.audioId);

        if (!peaks) {
            peaks = readWaveformPeaks(waveform);
            this.waveformPeaks.set(region.audioId, peaks);
        }

        const { start, width } = getWaveformColumns(region);
        const end = Math.min(Math.ceil(start + width), peaks.length);
        let peak = 0;

        for (
            let column = Math.max(Math.floor(start), 0);
            column < end;
            column++
        ) {
            peak = Math.max(peak, peaks[column]);
        }

        this.regionPeaks.set(region, peak);

        return peak;
    };

    /** Plays a library sound on its own, replacing any other preview. */
    previewSound = (soundId: string, loadFile: () => Promise<File>) =>
        this.preview.play(soundId, loadFile);

    /** Plays an instrument's preview notes, replacing any other preview. */
    previewInstrument = (definition: InstrumentDefinition) =>
        this.preview.playInstrument(definition);

    stopPreview = this.preview.stop;
    subscribePreview = this.preview.subscribe;
    getPreview = this.preview.getState;

    getAudioFile = (audioId: string) => this.audioFiles.get(audioId);

    /** Renders part of the song as heard, faster than real time. */
    bounce = (
        tracks: Track[],
        options: Omit<Parameters<typeof renderSong>[2], "bpm">
    ) =>
        renderSong(tracks, this.getRegionSource, {
            ...options,
            bpm: this.bpm,
        });

    /** The rate audio is decoded and played at, and bounces default to. */
    getSampleRate = () => Tone.getContext().sampleRate;

    /**
     * The track's current peak in dB. It jumps up instantly and falls at a
     * fixed rate, however often it is read.
     */
    getTrackLevel = (trackId: string) => {
        const trackChannel = this.channels.get(trackId);

        if (!trackChannel) {
            return -Infinity;
        }

        const channels = trackChannel.meter.getValue() as Float32Array[];
        const peak = channels.reduce(
            (loudest, samples) =>
                samples.reduce(
                    (max, sample) => Math.max(max, Math.abs(sample)),
                    loudest
                ),
            0
        );
        const now = performance.now();
        const secondsSinceRead = (now - trackChannel.levelReadAt) / 1000;

        trackChannel.level = Math.max(
            Tone.gainToDb(peak),
            trackChannel.level - METER_FALL_DB_PER_SECOND * secondsSinceRead
        );
        trackChannel.levelReadAt = now;

        return trackChannel.level;
    };

    getEffectProcessor = (effectId: string) => {
        for (const { effects } of this.channels.values()) {
            const effect = effects.get(effectId);

            if (effect) {
                return effect.processor;
            }
        }
    };

    /** Makes a file playable, from the disk cache where it can. */
    private prepare(file: File, isOwned: boolean) {
        const context = Tone.getContext();

        return prepareAudio(file, {
            isOwned,
            sampleRate: context.sampleRate,
            decode: (bytes) => context.decodeAudioData(bytes),
        });
    }

    private storeAudio(
        audioId: string,
        { file, source, waveform, cacheKey }: PreparedAudio
    ) {
        this.sources.set(audioId, source);
        this.cacheKeys.set(audioId, cacheKey);
        this.audioFiles.set(audioId, file);
        this.waveforms.set(audioId, waveform);
    }

    /**
     * Once the project has settled, deletes cached audio that no project has
     * used for a long while.
     */
    private schedulePrune() {
        if (this.pruneTimer !== null) {
            clearTimeout(this.pruneTimer);
        }

        this.pruneTimer = setTimeout(() => {
            this.pruneTimer = null;

            const inUse = new Set(
                [...this.cacheKeys.values()].filter(
                    (key): key is string => key !== null
                )
            );

            pruneAudioCache(inUse).catch((error: unknown) =>
                console.warn("Couldn't clean up cached audio", error)
            );
        }, PRUNE_DELAY_MS);
    }

    /** The audio a region plays: its original, or its stretched copy. */
    private getRegionSource = (region: StretchedAudio) =>
        region.stretch === 1
            ? this.sources.get(region.audioId)
            : this.stretchedSources.get(getStretchKey(region));

    private getChannel(trackId: string): TrackChannel {
        return this.channels.get(trackId) ?? this.createChannel(trackId);
    }

    private createChannel(trackId: string) {
        // Wired to its output bus by `syncOutput`, once every channel exists.
        const channel =
            trackId === MASTER_TRACK_ID
                ? new Tone.Volume().toDestination()
                : // Tone defaults to one channel, which would make every track mono.
                  new Tone.Channel({ channelCount: 2 });
        const meter = new Tone.Analyser({
            type: "waveform",
            size: METER_SAMPLES,
            channels: 2,
        });

        channel.connect(meter);

        const trackChannel: TrackChannel = {
            input: new Tone.Gain().connect(channel),
            instrument: null,
            midiRegions: [],
            effects: new Map(),
            wiredChain: "",
            channel,
            outputId: null,
            volume: 0,
            pan: 0,
            meter,
            level: -Infinity,
            levelReadAt: 0,
        };

        this.channels.set(trackId, trackChannel);

        return trackChannel;
    }

    /**
     * Wires the track's channel to the bus it plays into. Changing it during
     * playback moves the sound over at once.
     */
    private syncOutput(trackChannel: TrackChannel, track: Track) {
        if (track.isMaster) {
            return;
        }

        // A bus that doesn't exist, which the app never lets happen, would
        // leave the track unheard.
        const outputId =
            track.outputId !== null && this.channels.has(track.outputId)
                ? track.outputId
                : MASTER_TRACK_ID;

        if (trackChannel.outputId === outputId) {
            return;
        }

        const { channel, meter } = trackChannel;

        // Everything, rather than only the old bus, which may be gone
        // already. That takes the meter's tap with it.
        channel.disconnect();
        channel.connect(meter);
        channel.connect(this.getChannel(outputId).input);
        trackChannel.outputId = outputId;
    }

    /** Builds, updates or swaps the instrument feeding the track's input. */
    private syncInstrument(
        trackChannel: TrackChannel,
        instrument: InstrumentInstance | null
    ) {
        const active = trackChannel.instrument;

        if (active && active.id !== instrument?.id) {
            active.processor.dispose();
            trackChannel.instrument = null;
        }

        if (!instrument) {
            return;
        }

        if (!trackChannel.instrument) {
            const processor = getInstrumentDefinition(
                instrument.type
            ).createProcessor(instrument.values);

            processor.output.connect(trackChannel.input);
            trackChannel.instrument = {
                id: instrument.id,
                processor,
                values: instrument.values,
            };
        } else if (trackChannel.instrument.values !== instrument.values) {
            trackChannel.instrument.processor.update(instrument.values);
            trackChannel.instrument.values = instrument.values;
        }
    }

    private syncEffects(trackChannel: TrackChannel, effects: EffectInstance[]) {
        const active = trackChannel.effects;

        for (const { id, type, values } of effects) {
            const effect = active.get(id);

            if (!effect) {
                active.set(id, {
                    processor:
                        getEffectDefinition(type).createProcessor(values),
                    values,
                });
            } else if (effect.values !== values) {
                effect.processor.update(values);
                effect.values = values;
            }
        }

        const chain = effects
            .filter(({ bypassed }) => !bypassed)
            .map(({ id }) => id);

        if (chain.join() !== trackChannel.wiredChain) {
            this.wireChain(trackChannel, chain);
            trackChannel.wiredChain = chain.join();
        }

        // Only after rewiring, so a removed effect is never left in the path.
        const effectIds = new Set(effects.map(({ id }) => id));

        active.forEach(({ processor }, id) => {
            if (!effectIds.has(id)) {
                processor.dispose();
                active.delete(id);
            }
        });
    }

    private wireChain(trackChannel: TrackChannel, chain: string[]) {
        const { input, effects, channel } = trackChannel;

        input.disconnect();
        effects.forEach(({ processor }) => processor.output.disconnect());

        const last = chain.reduce<Tone.ToneAudioNode>((previous, id) => {
            const { processor } = effects.get(id) as ActiveEffect;

            previous.connect(processor.input);

            return processor.output;
        }, input);

        last.connect(channel);
    }

    private syncRegion(
        region: AudioRegion,
        trackId: string,
        destination: Tone.ToneAudioNode
    ) {
        const voice = this.regionVoices.get(region.id);
        const source = this.getRegionSource(region);
        const sourceKey = getStretchKey(region);

        if (!source) {
            return;
        }

        if (!voice) {
            const created: RegionVoice = {
                source,
                sourceKey,
                destination,
                trackId,
                startTime: region.startTime,
                offset: region.offset,
                duration: region.duration,
                runs: new Set(),
            };

            this.regionVoices.set(region.id, created);
            this.rescheduleVoice(created);

            return;
        }

        if (
            voice.trackId !== trackId ||
            voice.sourceKey !== sourceKey ||
            voice.source !== source ||
            voice.startTime !== region.startTime ||
            voice.offset !== region.offset ||
            voice.duration !== region.duration
        ) {
            voice.trackId = trackId;
            voice.destination = destination;
            voice.sourceKey = sourceKey;
            voice.source = source;
            voice.startTime = region.startTime;
            voice.offset = region.offset;
            voice.duration = region.duration;
            this.rescheduleVoice(voice);
        }
    }

    /** Frees the channel and effects of every track that was removed. */
    private removeDeletedChannels(tracks: Track[]) {
        const trackIds = new Set(tracks.map(({ id }) => id));

        this.channels.forEach((trackChannel, trackId) => {
            if (trackIds.has(trackId) || trackId === MASTER_TRACK_ID) {
                return;
            }

            trackChannel.instrument?.processor.dispose();
            trackChannel.effects.forEach(({ processor }) =>
                processor.dispose()
            );
            trackChannel.input.dispose();
            trackChannel.channel.dispose();
            trackChannel.meter.dispose();
            this.channels.delete(trackId);
        });
    }

    private removeDeletedRegions(tracks: Track[]) {
        const regionIds = new Set(
            tracks.flatMap(({ regions }) => regions.map(({ id }) => id))
        );

        this.regionVoices.forEach((voice, regionId) => {
            if (!regionIds.has(regionId)) {
                this.streamer.cutVoice(voice, Tone.now());
                this.regionVoices.delete(regionId);
            }
        });
    }

    /**
     * Starts the transport once the audio due first has been read, so the
     * start of playback isn't missed while it loads.
     */
    private async startTransport() {
        const start = ++this.startCount;
        const position = Tone.getTransport().seconds;

        await this.preloadRegions(position);

        // Stopped, paused or moved meanwhile.
        if (start !== this.startCount || this.transportState !== "playing") {
            return;
        }

        const transport = Tone.getTransport();
        const startAt = Tone.now() + START_DELAY;

        transport.start(startAt);
        this.armLoop(position);
        this.metronome.arm(position, startAt);
        this.metronome.queue(this.activeLoop);
        this.notes.arm(position, startAt);
        this.queueNotes();
        this.isStreaming = true;
        this.streamStartedAt = startAt;
        this.streamer.arm(position, startAt);
        this.queueRegions();
        // Unlike animation frames, this keeps running in a background tab.
        this.queueTimer = Tone.getContext().setInterval(
            this.queueAhead,
            QUEUE_INTERVAL
        );
        this.frame = requestAnimationFrame(this.tick);
    }

    /** Reads the first audio of every region playing from `position`. */
    private async preloadRegions(position: number) {
        const reads: Promise<unknown>[] = [];

        this.regionVoices.forEach(({ source, startTime, offset, duration }) => {
            const from = Math.max(position, startTime);

            if (
                from >= startTime + duration ||
                from >= position + PRELOAD_SECONDS
            ) {
                return;
            }

            const seconds = offset + from - startTime;
            const last = getFirstBlock(source, seconds + PRELOAD_SECONDS);

            for (
                let index = getFirstBlock(source, seconds);
                index <= last;
                index++
            ) {
                reads.push(source.readBlock(index).catch(() => null));
            }
        });

        let timeout: ReturnType<typeof setTimeout> | undefined;

        await Promise.race([
            Promise.all(reads),
            new Promise((resolve) => {
                timeout = setTimeout(resolve, PRELOAD_TIMEOUT_MS);
            }),
        ]);
        clearTimeout(timeout);
    }

    private haltTransport() {
        const transport = Tone.getTransport();
        const position = this.wrapPosition(transport.seconds);

        this.startCount++;
        // Unlike pause(), stop() also cancels a start that is still pending.
        transport.stop();
        transport.seconds = position;
        this.streamer.cutAll(Tone.now());
        this.isStreaming = false;
        this.metronome.cancelUpcoming();
        this.silenceInstruments();
        this.activeLoop = null;

        if (this.queueTimer !== null) {
            Tone.getContext().clearInterval(this.queueTimer);
            this.queueTimer = null;
        }

        if (this.frame !== null) {
            cancelAnimationFrame(this.frame);
            this.frame = null;
        }
    }

    /** Starts following the loop, unless playback is already past its end. */
    private armLoop(position: number) {
        this.activeLoop =
            this.loop && position < this.loop.end ? this.loop : null;
    }

    /**
     * Restarts the notes from `position` at audio time `now`, without
     * stopping. Notes already handed over can't be reworked, so they stop.
     */
    private rearmNotes(position: number, now: number) {
        this.silenceInstruments();
        this.notes.arm(
            this.wrapPosition(position + START_DELAY),
            now + START_DELAY
        );
        this.queueNotes();
    }

    private silenceInstruments() {
        const now = Tone.now();

        this.channels.forEach(({ instrument }) =>
            instrument?.processor.silence(now)
        );
    }

    private queueNotes() {
        const sources: NoteSource[] = [];

        this.channels.forEach(({ instrument, midiRegions }) => {
            if (instrument && midiRegions.length > 0) {
                sources.push({
                    regions: midiRegions,
                    processor: instrument.processor,
                });
            }
        });
        this.notes.queue(sources, this.bpm, this.activeLoop);
    }

    private queueAhead = () => {
        this.queueRegions();
        this.metronome.queue(this.activeLoop);
        this.queueNotes();
    };

    private queueRegions() {
        const now = Tone.now();
        // The lead grows with how long playback has run, so it never jumps.
        const lead = Math.min(
            MIN_REGION_QUEUE_AHEAD + Math.max(now - this.streamStartedAt, 0),
            MAX_REGION_QUEUE_AHEAD
        );

        this.streamer.queue(
            this.regionVoices.values(),
            this.activeLoop,
            now + lead
        );
    }

    private wrapPosition(seconds: number) {
        const loop = this.activeLoop;

        if (!loop || seconds < loop.end) {
            return seconds;
        }

        return loop.start + ((seconds - loop.start) % (loop.end - loop.start));
    }

    private moveTransport(seconds: number) {
        Tone.getTransport().seconds = seconds;
        this.setPosition(seconds);
    }

    /** Applies a change to a region while the song is playing. */
    private rescheduleVoice(voice: RegionVoice) {
        if (!this.isStreaming) {
            return;
        }

        const when = Tone.now() + START_DELAY;

        this.streamer.cutVoice(voice, when);
        this.streamer.requeue(
            voice,
            this.wrapPosition(Tone.getTransport().seconds + START_DELAY),
            when,
            this.activeLoop
        );
    }

    private tick = () => {
        const position = this.wrapPosition(Tone.getTransport().seconds);

        if (position >= this.timelineSeconds) {
            this.stop();

            return;
        }

        this.setPosition(position);
        this.frame = requestAnimationFrame(this.tick);
    };

    private setPosition(position: number) {
        this.position = position;
        this.positionListeners.forEach((listener) => listener());
    }

    private setTransportState(transportState: TransportState) {
        if (this.transportState === transportState) {
            return;
        }

        this.transportState = transportState;
        this.transportStateListeners.forEach((listener) => listener());
    }
}
