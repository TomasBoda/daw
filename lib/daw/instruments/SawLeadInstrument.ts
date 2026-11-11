import * as Tone from "tone";
import { smoothTo } from "../effects/effect";
import { formatNumber } from "../format";
import {
    createChangeGuard,
    createPoolProcessor,
    cutoffParam,
    defineInstrument,
    timeParam,
} from "./instrument";
import { VoicePool } from "./VoicePool";

/** Three detuned sawtooths through a low-pass: a big, bright lead. */
export const SawLeadInstrument = defineInstrument({
    type: "saw-lead",
    name: "Saw Lead",
    description: "Three detuned saws",
    category: "leads",
    params: {
        detune: {
            label: "Detune",
            min: 0,
            max: 60,
            default: 22,
            format: (value) => `${Math.round(value)} ct`,
        },
        cutoff: cutoffParam(4500),
        resonance: {
            label: "Resonance",
            min: 0.5,
            max: 12,
            default: 1,
            scale: "log",
            format: formatNumber,
        },
        release: timeParam("Release", 0.02, 2, 0.25),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: {
                    type: "fatsawtooth",
                    count: 3,
                    spread: values.detune,
                },
                envelope: {
                    attack: 0.01,
                    decay: 0.2,
                    sustain: 0.7,
                    release: values.release,
                },
            },
            -5
        );
        const filter = new Tone.Filter({
            type: "lowpass",
            frequency: values.cutoff,
            Q: values.resonance,
        });
        // Spreading the oscillators re-detunes each one, so only on change.
        const setSpread = createChangeGuard((spread: number) =>
            synth.set({ oscillator: { spread } })
        );

        return createPoolProcessor(synth, [filter], (next) => {
            setSpread(next.detune);
            smoothTo(filter.frequency, next.cutoff);
            smoothTo(filter.Q, next.resonance);
            synth.set({ envelope: { release: next.release } });
        });
    },
    preview: [72, 74, 76, 79, 76, 74, 72, 67].map((note, index) => ({
        note,
        time: index * 0.22,
        duration: index === 7 ? 0.6 : 0.2,
        velocity: 0.8,
    })),
});
