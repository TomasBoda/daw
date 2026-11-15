import * as Tone from "tone";
import { DEFAULT_BPM, QUEUE_AHEAD_SECONDS } from "../constants";
import {
    DEFAULT_SIGNATURE,
    getSecondsPerBarBeat,
    type Loop,
    type TimeSignature,
} from "./timeline";

const CLICK_SECONDS = 0.04;
const CLICK_DECAY_SECONDS = 0.008;
const DOWNBEAT_HZ = 1760;
const BEAT_HZ = 1320;
const CLICK_GAIN = 0.5;
/** Keeps rounding from making a position just past a beat skip that beat. */
const BEAT_TOLERANCE = 1e-6;

interface ClickSounds {
    output: Tone.Gain;
    downbeat: AudioBuffer;
    beat: AudioBuffer;
}

interface QueuedClick {
    source: AudioBufferSourceNode;
    when: number;
}

const createClickBuffer = (frequency: number) => {
    const context = Tone.getContext();
    const { sampleRate } = context;
    const buffer = context.createBuffer(
        1,
        Math.ceil(CLICK_SECONDS * sampleRate),
        sampleRate
    );
    const samples = buffer.getChannelData(0);

    samples.forEach((_, index) => {
        const time = index / sampleRate;

        samples[index] =
            Math.sin(2 * Math.PI * frequency * time) *
            Math.exp(-time / CLICK_DECAY_SECONDS);
    });

    return buffer;
};

/**
 * Plays a click on every beat of the timeline's grid, with a higher one on the
 * first beat of each bar. It goes straight to the speakers, so the master's
 * fader and effects don't touch it and soloing a track doesn't silence it.
 */
export class Metronome {
    private isEnabled = false;
    private bpm = DEFAULT_BPM;
    private signature = DEFAULT_SIGNATURE;
    private sounds: ClickSounds | null = null;
    private queued: QueuedClick[] = [];
    /** Counting resumes from this point on the timeline, at this audio time. */
    private nextPosition = 0;
    private nextTime = 0;

    setEnabled(isEnabled: boolean) {
        this.isEnabled = isEnabled;

        if (!isEnabled) {
            this.cancelUpcoming();
        }
    }

    setBpm(bpm: number) {
        this.bpm = bpm;
    }

    /** Which beats click, and which of them start a bar. */
    setSignature(signature: TimeSignature) {
        this.signature = signature;
    }

    /** Lines up the beats so that `position` is heard at audio time `time`. */
    arm(position: number, time: number) {
        this.cancelUpcoming();
        this.nextPosition = position;
        this.nextTime = time;
    }

    /** Queues the clicks due soon. `loop` is the loop being followed, if any. */
    queue(loop: Loop | null) {
        const secondsPerBeat = getSecondsPerBarBeat(this.bpm, this.signature);
        const now = Tone.now();
        const horizon = now + QUEUE_AHEAD_SECONDS;

        this.queued = this.queued.filter(({ when }) => when > now);

        // Beats keep being counted while muted, so turning the click on
        // mid-song needs no realigning.
        while (true) {
            const beat = Math.ceil(
                this.nextPosition / secondsPerBeat - BEAT_TOLERANCE
            );
            const beatPosition = beat * secondsPerBeat;

            if (loop && beatPosition >= loop.end - BEAT_TOLERANCE) {
                this.nextTime += loop.end - this.nextPosition;
                this.nextPosition = loop.start;

                continue;
            }

            const when = this.nextTime + beatPosition - this.nextPosition;

            if (when >= horizon) {
                return;
            }

            if (this.isEnabled) {
                this.playClick(beat % this.signature.beats === 0, when);
            }

            this.nextPosition = beatPosition + secondsPerBeat;
            this.nextTime = when + secondsPerBeat;
        }
    }

    /** Silences queued clicks, but lets one that is already sounding finish. */
    cancelUpcoming() {
        const now = Tone.now();

        this.queued
            .filter(({ when }) => when > now)
            .forEach(({ source }) => source.stop());
        this.queued = [];
    }

    dispose() {
        this.cancelUpcoming();
        this.sounds?.output.dispose();
        this.sounds = null;
    }

    /** Created on first use, because this class is also built on the server. */
    private getSounds() {
        this.sounds ??= {
            output: new Tone.Gain(CLICK_GAIN).toDestination(),
            downbeat: createClickBuffer(DOWNBEAT_HZ),
            beat: createClickBuffer(BEAT_HZ),
        };

        return this.sounds;
    }

    private playClick(isDownbeat: boolean, when: number) {
        const { output, downbeat, beat } = this.getSounds();
        const source = Tone.getContext().createBufferSource();

        source.buffer = isDownbeat ? downbeat : beat;
        Tone.connect(source, output);
        source.start(when);
        this.queued.push({ source, when });
    }
}
