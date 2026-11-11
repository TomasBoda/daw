import * as Tone from "tone";
import { smoothTo } from "../effects/effect";
import { formatPercent, formatRate } from "../format";
import {
    createPoolProcessor,
    cutoffParam,
    defineInstrument,
    timeParam,
} from "./instrument";
import { VoicePool } from "./VoicePool";

/** A hollow square wave with vibrato, as on an old games console. */
export const SquareLeadInstrument = defineInstrument({
    type: "square-lead",
    name: "Square Lead",
    description: "Hollow chiptune lead with vibrato",
    category: "leads",
    params: {
        vibrato: {
            label: "Vibrato",
            min: 0,
            max: 0.6,
            default: 0.15,
            format: formatPercent,
        },
        rate: {
            label: "Rate",
            min: 1,
            max: 10,
            default: 5.5,
            scale: "log",
            format: formatRate,
        },
        tone: { ...cutoffParam(5000, 500, 14000), label: "Tone" },
        release: timeParam("Release", 0.02, 1.5, 0.15),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: { type: "square" },
                envelope: {
                    attack: 0.005,
                    decay: 0.1,
                    sustain: 0.8,
                    release: values.release,
                },
            },
            -7
        );
        const vibrato = new Tone.Vibrato({
            frequency: values.rate,
            depth: values.vibrato,
        });
        const filter = new Tone.Filter({
            type: "lowpass",
            frequency: values.tone,
        });

        return createPoolProcessor(synth, [vibrato, filter], (next) => {
            smoothTo(vibrato.frequency, next.rate);
            smoothTo(vibrato.depth, next.vibrato);
            smoothTo(filter.frequency, next.tone);
            synth.set({ envelope: { release: next.release } });
        });
    },
    preview: [72, 76, 79, 84, 79, 76, 77, 74].map((note, index) => ({
        note,
        time: index * 0.25,
        duration: index === 7 ? 0.7 : 0.22,
        velocity: 0.8,
    })),
});
