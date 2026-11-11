import * as Tone from "tone";
import {
    DEFAULT_BPM,
    MASTER_TRACK_ID,
    MIN_VOLUME_DB,
    QUEUE_AHEAD_SECONDS,
    REGION_FADE_SECONDS,
} from "../constants";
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
import { stretchAudio } from "./stretch/stretchAudio";
import type { Loop } from "./timeline";
import {
    createId,
    type AudioRegion,
    type EffectInstance,
    type InstrumentInstance,
    type MidiRegion,
    type RegionRange,
    type Track,
} from "./tracks";
import { createWaveform } from "./waveform";

export type TransportState = "stopped" | "playing" | "paused";

interface DecodedAudio {
    file: File;
    buffer: AudioBuffer;
}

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
 * A track's signal path: regions, or the instrument -> input -> effects ->
 * channel (fader).
 */
interface TrackChannel {
    input: Tone.Gain;
    /** An instrument track's instrument, feeding `input`. */
    instrument: ActiveInstrument | null;
    /** An instrument track's regions, which the note scheduler reads. */
    midiRegions: MidiRegion[];
    effects: Map<string, ActiveEffect>;
    /** The non-bypassed effects as currently wired, in order. */
    wiredChain: string;
    /**
     * A plain Volume on the master: Tone silences every Channel that isn't
     * soloed, which would mute the whole mix whenever a track is soloed.
     */
    channel: Tone.Channel | Tone.Volume;
    /** The dB value last sent to the channel, including mute. */
    volume: number;
    /** The pan last sent to the channel. */
    pan: number;
    /** Taps the signal after the fader, so it reflects what is really heard. */
    meter: Tone.Analyser;
    /** The peak last reported in dB, and when it was read. */
    level: number;
    levelReadAt: number;
}

interface RegionVoice extends RegionRange {
    player: Tone.Player;
    trackId: string;
    /** Which audio the player holds, from `getStretchKey`. */
    bufferKey: string;
}

type StretchedAudio = Pick<AudioRegion, "audioId" | "stretch">;

const getStretchKey = ({ audioId, stretch }: StretchedAudio) =>
    `${audioId}@${stretch}`;

type Listener = () => void;

/** Gives Web Audio time to schedule every player on the same sample. */
const START_DELAY = 0.05;
const VOLUME_RAMP = 0.02;
/** Long enough to see every sample between two animation frames. */
const METER_SAMPLES = 1024;
const METER_FALL_DB_PER_SECOND = 30;
const QUEUE_INTERVAL = 0.025;
/** How long a note plays when the piano roll auditions it. */
const AUDITION_SECONDS = 0.3;
const AUDITION_DELAY = 0.01;

/**
 * Owns all Tone.js objects: one channel and effect chain per track, and one
 * player per region. Every track feeds the master track's chain. React holds
 * the song state and pushes it here with `syncTracks`. The transport lives here
 * so the playhead can update every frame without re-rendering the whole app.
 */
export class DawEngine {
    private buffers = new Map<string, AudioBuffer>();
    /**
     * Stretched copies of the audio, by `getStretchKey`. Each is rendered
     * before any region refers to it, so playback never waits for one.
     */
    private stretchedBuffers = new Map<string, AudioBuffer>();
    private pendingStretches = new Map<string, Promise<void>>();
    /**
     * The original files, which is what a saved project contains: a copy in
     * memory, or the file in the project folder once it has been written.
     */
    private audioFiles = new Map<string, File>();
    /** Each import by its content, so the same audio is only kept once. */
    private importsByHash = new Map<string, Promise<ImportedAudio>>();
    /** Content hashes, worked out only when an import of the same size comes. */
    private audioHashes = new Map<string, Promise<string>>();
    private waveforms = new Map<string, string>();
    private channels = new Map<string, TrackChannel>();
    private regionVoices = new Map<string, RegionVoice>();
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
    /** The audio time of the next repeat that hasn't been queued yet. */
    private nextLoopStart = 0;
    /** The audio time of the latest repeat already queued. */
    private queuedLoopStart: number | null = null;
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
        const bytes = await file.arrayBuffer();
        const hash = await hashBytes(bytes);

        for (;;) {
            const known = this.importsByHash.get(hash);

            if (!known) {
                break;
            }

            const found = await known.catch(() => null);

            // Audio released since, or an import that failed, doesn't count.
            if (found && this.buffers.has(found.audioId)) {
                return found;
            }

            if (this.importsByHash.get(hash) === known) {
                this.importsByHash.delete(hash);
            }
        }

        // Registered before any await, so a second import of the same audio
        // made meanwhile waits for this one rather than decoding it again.
        const imported = this.addImport(file, bytes, hash);

        this.importsByHash.set(hash, imported);

        return imported;
    }

    private async addImport(
        file: File,
        bytes: ArrayBuffer,
        hash: string
    ): Promise<ImportedAudio> {
        const existing = await this.findAudio(bytes.byteLength, hash);

        if (existing) {
            return existing;
        }

        const audioId = createId("audio");
        const audio = await this.decode(file, bytes, true);

        this.storeAudio(audioId, audio);
        this.audioHashes.set(audioId, Promise.resolve(hash));

        return { audioId, duration: audio.buffer.duration };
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

            const buffer = this.buffers.get(audioId);

            if (buffer && (await known.catch(() => null)) === hash) {
                return { audioId, duration: buffer.duration };
            }
        }

        return null;
    }

    /**
     * Keeps the project folder's copy of the audio instead of the one in
     * memory, which frees that memory, as the folder's file never changes.
     */
    setAudioFile(audioId: string, file: File) {
        if (this.audioFiles.has(audioId)) {
            this.audioFiles.set(audioId, file);
        }
    }

    /** Forgets audio the song no longer uses, whose file has been deleted. */
    releaseAudio(audioIds: Iterable<string>) {
        for (const audioId of audioIds) {
            this.buffers.delete(audioId);
            this.audioFiles.delete(audioId);
            this.audioHashes.delete(audioId);
            this.waveforms.delete(audioId);

            for (const key of this.stretchedBuffers.keys()) {
                if (key.startsWith(`${audioId}@`)) {
                    this.stretchedBuffers.delete(key);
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

        if (audio.stretch === 1 || this.stretchedBuffers.has(key)) {
            return Promise.resolve();
        }

        let pending = this.pendingStretches.get(key);

        if (!pending) {
            const buffer = this.buffers.get(audio.audioId);

            if (!buffer) {
                return Promise.reject(new Error("The audio isn't loaded"));
            }

            pending = stretchAudio(buffer, audio.stretch)
                .then((stretched) => {
                    this.stretchedBuffers.set(key, stretched);
                })
                .finally(() => this.pendingStretches.delete(key));
            this.pendingStretches.set(key, pending);
        }

        return pending;
    }

    /**
     * Clears the whole song and keeps only these files, with the stretched
     * audio its regions need. Decoding and stretching come first, so a damaged
     * file leaves the current song playing untouched. Once `signal` aborts, it
     * throws instead of replacing anything.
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
             * change, so they needn't be copied into memory.
             */
            isOwned?: boolean;
            /** Receives how many of the files have decoded so far. */
            onProgress?: (decoded: number, total: number) => void;
        } = {}
    ) {
        // Everything is scheduled by hand, so Tone's scheduling lookahead would
        // only make the transport report a position ahead of what is audible.
        Tone.getContext().lookAhead = 0;

        let decodedCount = 0;
        const decoded = await Promise.all(
            [...files].map(async ([audioId, file]) => {
                const audio = await this.decode(
                    file,
                    await file.arrayBuffer(),
                    !isOwned
                );

                decodedCount++;
                onProgress?.(decodedCount, files.size);

                return [audioId, audio] as const;
            })
        );

        const buffers = new Map(
            decoded.map(([audioId, { buffer }]) => [audioId, buffer])
        );
        const needed = new Map(
            stretched
                .filter(({ stretch }) => stretch !== 1)
                .map((audio) => [getStretchKey(audio), audio])
        );
        const rendered = await Promise.all(
            [...needed].map(async ([key, { audioId, stretch }]) => {
                const buffer = buffers.get(audioId);

                if (!buffer) {
                    throw new Error(`No audio to stretch for ${key}`);
                }

                return [key, await stretchAudio(buffer, stretch)] as const;
            })
        );

        // A song that loaded meanwhile must not lose its audio to this one.
        signal?.throwIfAborted();
        this.unload();
        decoded.forEach(([audioId, audio]) => {
            this.storeAudio(audioId, audio);
        });
        rendered.forEach(([key, buffer]) => {
            this.stretchedBuffers.set(key, buffer);
        });
    }

    unload() {
        this.haltTransport();
        this.regionVoices.forEach(({ player }) => player.dispose());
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
        this.buffers.clear();
        this.stretchedBuffers.clear();
        this.audioFiles.clear();
        this.importsByHash.clear();
        this.audioHashes.clear();
        this.waveforms.clear();
        this.returnPosition = 0;
        this.moveTransport(0);
        this.setTransportState("stopped");
    }

    syncTracks(tracks: Track[], timelineSeconds: number) {
        this.timelineSeconds = timelineSeconds;
        this.removeDeletedRegions(tracks);
        this.removeDeletedChannels(tracks);

        for (const track of tracks) {
            const trackChannel = this.getChannel(track.id);

            // Tone.Channel's own `mute` stores its state in the volume param,
            // so moving a fader on a muted channel would unmute it.
            const silent = track.muted || track.volume <= MIN_VOLUME_DB;
            const volume = silent ? -Infinity : track.volume;

            if (trackChannel.volume !== volume) {
                trackChannel.channel.volume.rampTo(volume, VOLUME_RAMP);
                trackChannel.volume = volume;
            }

            if (trackChannel.channel instanceof Tone.Channel) {
                if (trackChannel.channel.solo !== track.soloed) {
                    trackChannel.channel.solo = track.soloed;
                }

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
        this.armLoop(position, now);
        this.metronome.arm(position, now);
        this.rearmNotes(position, now);
        this.regionVoices.forEach((voice) => {
            this.scheduleVoice(
                voice,
                now + START_DELAY,
                this.wrapPosition(position + START_DELAY)
            );
        });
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
            this.startTransport();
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
        renderSong(tracks, this.getRegionBuffer, {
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

    /**
     * Keeps a copy of the bytes when asked, as a file the user picked may
     * change or vanish on disk.
     */
    private async decode(
        file: File,
        bytes: ArrayBuffer,
        keepCopy: boolean
    ): Promise<DecodedAudio> {
        // Decoding empties `bytes`, so this has to be copied before that.
        const stored = keepCopy
            ? new File([bytes], file.name, { type: file.type })
            : file;

        return {
            file: stored,
            buffer: await Tone.getContext().decodeAudioData(bytes),
        };
    }

    private storeAudio(audioId: string, { file, buffer }: DecodedAudio) {
        this.buffers.set(audioId, buffer);
        this.audioFiles.set(audioId, file);
        this.waveforms.set(audioId, createWaveform(buffer));
    }

    /** The audio a region plays: its original, or its stretched copy. */
    private getRegionBuffer = (region: StretchedAudio) =>
        region.stretch === 1
            ? this.buffers.get(region.audioId)
            : this.stretchedBuffers.get(getStretchKey(region));

    private getChannel(trackId: string): TrackChannel {
        return this.channels.get(trackId) ?? this.createChannel(trackId);
    }

    private createChannel(trackId: string) {
        const channel =
            trackId === MASTER_TRACK_ID
                ? new Tone.Volume().toDestination()
                : // Tone defaults to one channel, which would make every track mono.
                  new Tone.Channel({ channelCount: 2 }).connect(
                      this.getChannel(MASTER_TRACK_ID).input
                  );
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
            volume: 0,
            pan: 0,
            meter,
            level: -Infinity,
            levelReadAt: 0,
        };

        this.channels.set(trackId, trackChannel);

        return trackChannel;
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
        let voice = this.regionVoices.get(region.id);
        const buffer = this.getRegionBuffer(region);
        const bufferKey = getStretchKey(region);

        if (!buffer) {
            return;
        }

        if (!voice) {
            voice = {
                player: new Tone.Player({
                    url: buffer,
                    fadeIn: REGION_FADE_SECONDS,
                    fadeOut: REGION_FADE_SECONDS,
                }).connect(destination),
                trackId,
                bufferKey,
                startTime: region.startTime,
                offset: region.offset,
                duration: region.duration,
            };
            this.regionVoices.set(region.id, voice);
            this.rescheduleVoice(voice);

            return;
        }

        if (voice.trackId !== trackId) {
            voice.player.disconnect();
            voice.player.connect(destination);
            voice.trackId = trackId;
        }

        const isRestretched = voice.bufferKey !== bufferKey;

        if (isRestretched) {
            voice.player.buffer = new Tone.ToneAudioBuffer(buffer);
            voice.bufferKey = bufferKey;
        }

        if (
            isRestretched ||
            voice.startTime !== region.startTime ||
            voice.offset !== region.offset ||
            voice.duration !== region.duration
        ) {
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

            // Disposing a soloed channel drops it from Tone's solo list without
            // telling the others, which would stay silent. Unsoloing does.
            if (trackChannel.channel instanceof Tone.Channel) {
                trackChannel.channel.solo = false;
            }

            trackChannel.channel.dispose();
            trackChannel.meter.dispose();
            this.channels.delete(trackId);
        });
    }

    private removeDeletedRegions(tracks: Track[]) {
        const regionIds = new Set(
            tracks.flatMap(({ regions }) => regions.map(({ id }) => id))
        );

        this.regionVoices.forEach(({ player }, regionId) => {
            if (!regionIds.has(regionId)) {
                player.dispose();
                this.regionVoices.delete(regionId);
            }
        });
    }

    private startTransport() {
        const transport = Tone.getTransport();
        const startAt = Tone.now() + START_DELAY;
        const position = transport.seconds;

        transport.start(startAt);
        this.armLoop(position, startAt);
        this.metronome.arm(position, startAt);
        this.metronome.queue(this.activeLoop);
        this.notes.arm(position, startAt);
        this.queueNotes();
        this.regionVoices.forEach((voice) => {
            this.scheduleVoice(voice, startAt, position);
        });
        // Unlike animation frames, this keeps running in a background tab.
        this.queueTimer = Tone.getContext().setInterval(
            this.queueAhead,
            QUEUE_INTERVAL
        );
        this.frame = requestAnimationFrame(this.tick);
    }

    private haltTransport() {
        const transport = Tone.getTransport();
        const position = this.wrapPosition(transport.seconds);

        // Unlike pause(), stop() also cancels a start that is still pending.
        transport.stop();
        transport.seconds = position;
        this.regionVoices.forEach(({ player }) => player.stop());
        this.metronome.cancelUpcoming();
        this.silenceInstruments();
        this.activeLoop = null;
        this.queuedLoopStart = null;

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
    private armLoop(position: number, time: number) {
        this.activeLoop =
            this.loop && position < this.loop.end ? this.loop : null;
        this.queuedLoopStart = null;

        if (this.activeLoop) {
            this.nextLoopStart = time + this.activeLoop.end - position;
        }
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
        this.queueLoopRepeats();
        this.metronome.queue(this.activeLoop);
        this.queueNotes();
    };

    private queueLoopRepeats() {
        const loop = this.activeLoop;

        if (!loop) {
            return;
        }

        while (this.nextLoopStart - Tone.now() < QUEUE_AHEAD_SECONDS) {
            const when = this.nextLoopStart;

            this.regionVoices.forEach((voice) => {
                this.scheduleVoice(voice, when, loop.start);
            });
            this.queuedLoopStart = when;
            this.nextLoopStart = when + loop.end - loop.start;
        }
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
        if (this.transportState !== "playing") {
            return;
        }

        const when = Tone.now() + START_DELAY;

        this.scheduleVoice(
            voice,
            when,
            this.wrapPosition(Tone.getTransport().seconds + START_DELAY)
        );

        // Scheduling cancels what was queued after it, so restore any repeat.
        if (
            this.activeLoop &&
            this.queuedLoopStart !== null &&
            this.queuedLoopStart > when
        ) {
            this.scheduleVoice(
                voice,
                this.queuedLoopStart,
                this.activeLoop.start
            );
        }
    }

    /** (Re)starts a region so it lines up with `position` at audio time `when`. */
    private scheduleVoice(voice: RegionVoice, when: number, position: number) {
        const { player, startTime, offset, duration } = voice;
        const elapsed = position - startTime;

        // Stopping exactly when the new start begins leaves no gap in the audio.
        player.stop(when);

        if (
            elapsed >= duration ||
            (this.activeLoop && startTime >= this.activeLoop.end)
        ) {
            return;
        }

        if (elapsed >= 0) {
            player.start(when, offset + elapsed, duration - elapsed);
        } else {
            player.start(when - elapsed, offset, duration);
        }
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
