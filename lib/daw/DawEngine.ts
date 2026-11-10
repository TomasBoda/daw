import * as Tone from "tone";
import type { EffectProcessor } from "./effects/effect";
import { getEffectDefinition } from "./effects/registry";
import { renderSong } from "./bounce";
import { Metronome } from "./metronome";
import { REGION_FADE_SECONDS } from "./regions";
import { MIN_VOLUME_DB, type Loop } from "./timeline";
import {
    MASTER_TRACK_ID,
    type EffectInstance,
    type Region,
    type RegionRange,
    type Track,
} from "./tracks";
import { createWaveform } from "./waveform";

export type TransportState = "stopped" | "playing" | "paused";

interface AudioSource {
    audioId: string;
    url: string;
}

interface DecodedAudio {
    file: File;
    buffer: AudioBuffer;
}

interface ActiveEffect {
    processor: EffectProcessor;
    values: EffectInstance["values"];
}

/** A track's signal path: regions -> input -> effects -> channel (fader). */
interface TrackChannel {
    input: Tone.Gain;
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
}

type Listener = () => void;

/** Gives Web Audio time to schedule every player on the same sample. */
const START_DELAY = 0.05;
const VOLUME_RAMP = 0.02;
/** Long enough to see every sample between two animation frames. */
const METER_SAMPLES = 1024;
const METER_FALL_DB_PER_SECOND = 30;
/** How far ahead each loop repeat is queued, so it starts sample-accurately. */
const LOOP_QUEUE_AHEAD = 0.15;
const QUEUE_INTERVAL = 0.025;

/**
 * Owns all Tone.js objects: one channel and effect chain per track, and one
 * player per region. Every track feeds the master track's chain. React holds
 * the song state and pushes it here with `syncTracks`. The transport lives here
 * so the playhead can update every frame without re-rendering the whole app.
 */
export class DawEngine {
    private buffers = new Map<string, AudioBuffer>();
    /** The original files, which is what a saved project contains. */
    private audioFiles = new Map<string, File>();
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
    private transportState: TransportState = "stopped";
    private frame: number | null = null;
    private positionListeners = new Set<Listener>();
    private transportStateListeners = new Set<Listener>();

    /** Fetches audio from URLs and resolves with each source's duration. */
    async load(sources: AudioSource[]): Promise<Record<string, number>> {
        // Everything is scheduled by hand, so Tone's scheduling lookahead would
        // only make the transport report a position ahead of what is audible.
        Tone.getContext().lookAhead = 0;

        const loaded = await Promise.all(
            sources.map(async ({ audioId, url }) => {
                const response = await fetch(url);

                if (!response.ok) {
                    throw new Error(`Failed to fetch ${url}`);
                }

                const audio = await this.decode(
                    new File(
                        [await response.blob()],
                        url.split("/").pop() as string
                    )
                );

                this.storeAudio(audioId, audio);

                return [audioId, audio.buffer.duration] as const;
            })
        );

        return Object.fromEntries(loaded);
    }

    /** Decodes a local file and resolves with its duration. */
    async importAudio(audioId: string, file: File): Promise<number> {
        const audio = await this.decode(file);

        this.storeAudio(audioId, audio);

        return audio.buffer.duration;
    }

    /**
     * Clears the whole song and keeps only these files. Decoding comes first,
     * so a damaged file leaves the current song playing untouched.
     */
    async replaceAudio(files: Map<string, File>) {
        const decoded = await Promise.all(
            [...files].map(
                async ([audioId, file]) =>
                    [audioId, await this.decode(file)] as const
            )
        );

        this.unload();
        decoded.forEach(([audioId, audio]) => {
            this.storeAudio(audioId, audio);
        });
    }

    unload() {
        this.haltTransport();
        this.regionVoices.forEach(({ player }) => player.dispose());
        this.regionVoices.clear();
        this.channels.forEach(({ input, effects, channel, meter }) => {
            effects.forEach(({ processor }) => processor.dispose());
            input.dispose();
            channel.dispose();
            meter.dispose();
        });
        this.channels.clear();
        this.metronome.dispose();
        this.buffers.clear();
        this.audioFiles.clear();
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

            this.syncEffects(trackChannel, track.effects);

            for (const region of track.regions) {
                this.syncRegion(region, track.id, trackChannel.input);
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
        this.regionVoices.forEach((voice) => {
            this.scheduleVoice(
                voice,
                now + START_DELAY,
                this.wrapPosition(position + START_DELAY)
            );
        });
    }

    /**
     * Only the click needs to know the tempo. Regions are placed in seconds and
     * the Transport just counts seconds, so the audio carries on unchanged.
     */
    setBpm(bpm: number) {
        this.metronome.setBpm(bpm);

        if (this.transportState === "playing") {
            this.metronome.arm(
                this.wrapPosition(Tone.getTransport().seconds),
                Tone.now()
            );
        }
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

    getAudioFile = (audioId: string) => this.audioFiles.get(audioId);

    /** Renders part of the song as heard, faster than real time. */
    bounce = (tracks: Track[], options: Parameters<typeof renderSong>[2]) =>
        renderSong(tracks, (audioId) => this.buffers.get(audioId), options);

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

    /** Keeps a copy of the bytes, as the file on disk may change or vanish. */
    private async decode(file: File): Promise<DecodedAudio> {
        const bytes = await file.arrayBuffer();
        // Decoding empties `bytes`, so this has to be copied before that.
        const copy = new File([bytes], file.name, { type: file.type });

        return {
            file: copy,
            buffer: await Tone.getContext().decodeAudioData(bytes),
        };
    }

    private storeAudio(audioId: string, { file, buffer }: DecodedAudio) {
        this.buffers.set(audioId, buffer);
        this.audioFiles.set(audioId, file);
        this.waveforms.set(audioId, createWaveform(buffer));
    }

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
        region: Region,
        trackId: string,
        destination: Tone.ToneAudioNode
    ) {
        let voice = this.regionVoices.get(region.id);

        if (!voice) {
            const buffer = this.buffers.get(region.audioId);

            if (!buffer) {
                return;
            }

            voice = {
                player: new Tone.Player({
                    url: buffer,
                    fadeIn: REGION_FADE_SECONDS,
                    fadeOut: REGION_FADE_SECONDS,
                }).connect(destination),
                trackId,
                startTime: region.startTime,
                audioOffset: region.audioOffset,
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

        if (
            voice.startTime !== region.startTime ||
            voice.audioOffset !== region.audioOffset ||
            voice.duration !== region.duration
        ) {
            voice.startTime = region.startTime;
            voice.audioOffset = region.audioOffset;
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

    private queueAhead = () => {
        this.queueLoopRepeats();
        this.metronome.queue(this.activeLoop);
    };

    private queueLoopRepeats() {
        const loop = this.activeLoop;

        if (!loop) {
            return;
        }

        while (this.nextLoopStart - Tone.now() < LOOP_QUEUE_AHEAD) {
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
        const { player, startTime, audioOffset, duration } = voice;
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
            player.start(when, audioOffset + elapsed, duration - elapsed);
        } else {
            player.start(when - elapsed, audioOffset, duration);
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
