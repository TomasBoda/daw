import * as Tone from "tone";
import { smoothTo } from "../effects/effect";
import {
    createPoolProcessor,
    cutoffParam,
    defineInstrument,
    timeParam,
} from "./instrument";
import { VoicePool } from "./VoicePool";

/** A filtered square that dies away at once, for arpeggios and stabs. */
export const PluckInstrument = defineInstrument({
    type: "pluck",
    name: "Synth Pluck",
    description: "Short filtered square",
    category: "plucks",
    params: {
        cutoff: { ...cutoffParam(3200), label: "Tone" },
        decay: timeParam("Decay", 0.05, 2, 0.3),
        release: timeParam("Release", 0.02, 2, 0.25),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: { type: "square" },
                envelope: {
                    attack: 0.001,
                    decay: values.decay,
                    sustain: 0,
                    release: values.release,
                },
            },
            -9
        );
        const filter = new Tone.Filter({
            type: "lowpass",
            frequency: values.cutoff,
            rolloff: -24,
        });

        return createPoolProcessor(synth, [filter], (next) => {
            smoothTo(filter.frequency, next.cutoff);
            synth.set({
                envelope: { decay: next.decay, release: next.release },
            });
        });
    },
    preview: [
        60, 67, 72, 76, 57, 64, 69, 72, 53, 60, 65, 69, 55, 62, 67, 71,
    ].map((note, index) => ({
        note,
        time: index * 0.15,
        duration: 0.12,
        velocity: index % 4 === 0 ? 0.9 : 0.65,
    })),
});
