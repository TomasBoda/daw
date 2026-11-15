import * as Tone from "tone";
import { formatHertz, formatPercent } from "../format";
import { defineEffect, mixParam, smoothTo, whenWorkletsReady } from "./effect";

/**
 * Room Size spans the feedback the original Freeverb gives its comb filters,
 * from a small room's 0.6 s of decay to a hall's 11 s. Tone takes the feedback
 * itself as its room size, so its lower half barely rings, and at 1 the tail
 * would never die away.
 */
const MIN_FEEDBACK = 0.7;
const MAX_FEEDBACK = 0.98;

/**
 * Tone's comb filters add up to a reverb 8 to 21 dB louder than the sound
 * going in. This brings it within a dB of Reverb's at the same decay.
 */
const WET_GAIN_DB = -19;

/** A low-pass with no peak at its cutoff. Web Audio gives its Q in dB. */
const BUTTERWORTH_Q_DB = -3.0103;

const toFeedback = (roomSize: number) =>
    MIN_FEEDBACK + (MAX_FEEDBACK - MIN_FEEDBACK) * roomSize;

/**
 * Tone damps each comb filter with a one-pole filter that is only a rough
 * approximation: set above the sample rate over 2π (about 7 kHz) it boosts the
 * treble, at twice that it blows up, and every change swaps in a new filter
 * with a click. Set exactly there it passes the sound untouched, so a plain
 * low-pass ahead of the reverb damps it instead.
 */
const getTransparentDampening = () =>
    Tone.getContext().sampleRate / (2 * Math.PI);

export const FreeverbEffect = defineEffect({
    type: "freeverb",
    name: "Freeverb",
    category: "reverb",
    params: {
        roomSize: {
            label: "Room Size",
            min: 0,
            max: 1,
            default: 0.5,
            format: formatPercent,
        },
        damping: {
            label: "Damping",
            min: 500,
            max: 20000,
            default: 6000,
            scale: "log",
            format: formatHertz,
        },
        mix: mixParam(0.3),
    },
    createProcessor: (values) => {
        const input = new Tone.Gain();
        const damping = new Tone.BiquadFilter({
            type: "lowpass",
            frequency: values.damping,
            Q: BUTTERWORTH_Q_DB,
        });

        const reverb = new Tone.Freeverb({
            roomSize: toFeedback(values.roomSize),
            dampening: getTransparentDampening(),
            wet: 1,
        });

        const level = new Tone.Gain(Tone.dbToGain(WET_GAIN_DB));
        const dryWet = new Tone.CrossFade(values.mix);

        input.connect(dryWet.a);
        input.chain(damping, reverb, level, dryWet.b);

        return {
            input,
            output: dryWet,
            update: (next) => {
                smoothTo(reverb.roomSize, toFeedback(next.roomSize));
                smoothTo(damping.frequency, next.damping);
                smoothTo(dryWet.fade, next.mix);
            },
            dispose: () => {
                [input, damping, reverb, level, dryWet].forEach((node) =>
                    node.dispose()
                );
            },
            ready: whenWorkletsReady(reverb),
        };
    },
});
