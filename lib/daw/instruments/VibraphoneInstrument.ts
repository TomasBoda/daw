import * as Tone from "tone";
import { smoothTo } from "../effects/effect";
import { formatPercent, formatRate } from "../format";
import { createPoolProcessor, defineInstrument, timeParam } from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * Soft metal bars: the note with a quiet partial two octaves up, ringing
 * long through the shimmer of a spinning tremolo motor.
 */
export const VibraphoneInstrument = defineInstrument({
    type: "vibraphone",
    name: "Vibraphone",
    description: "Soft mallet with tremolo shimmer",
    category: "keys",
    params: {
        decay: timeParam("Decay", 0.5, 6, 3),
        motor: {
            label: "Motor",
            min: 0.5,
            max: 8,
            default: 4.5,
            scale: "log",
            format: formatRate,
        },
        depth: {
            label: "Depth",
            min: 0,
            max: 1,
            default: 0.5,
            format: formatPercent,
        },
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: { type: "custom", partials: [1, 0, 0, 0.25] },
                envelope: {
                    attack: 0.001,
                    decay: values.decay,
                    sustain: 0,
                    release: values.decay,
                },
            },
            -9
        );
        const tremolo = new Tone.Tremolo({
            frequency: values.motor,
            depth: values.depth,
            spread: 0,
        }).start();

        return createPoolProcessor(synth, [tremolo], (next) => {
            smoothTo(tremolo.frequency, next.motor);
            smoothTo(tremolo.depth, next.depth);
            synth.set({
                envelope: { decay: next.decay, release: next.decay },
            });
        });
    },
});
