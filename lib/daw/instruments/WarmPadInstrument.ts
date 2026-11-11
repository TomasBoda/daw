import * as Tone from "tone";
import { smoothTo } from "../effects/effect";
import {
    createChangeGuard,
    createPoolProcessor,
    cutoffParam,
    defineInstrument,
    timeParam,
} from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * Four detuned sawtooths, filtered dark, that swell in slowly and linger
 * after release.
 */
export const WarmPadInstrument = defineInstrument({
    type: "warm-pad",
    name: "Warm Pad",
    description: "Slow, dark detuned saws",
    category: "pads",
    params: {
        attack: timeParam("Attack", 0.01, 4, 0.8),
        release: timeParam("Release", 0.1, 6, 2.2),
        cutoff: cutoffParam(1400, 200, 8000),
        detune: {
            label: "Detune",
            min: 0,
            max: 80,
            default: 35,
            format: (value) => `${Math.round(value)} ct`,
        },
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: {
                    type: "fatsawtooth",
                    count: 4,
                    spread: values.detune,
                },
                envelope: {
                    attack: values.attack,
                    decay: 0.6,
                    sustain: 0.8,
                    release: values.release,
                },
            },
            -12
        );
        const filter = new Tone.Filter({
            type: "lowpass",
            frequency: values.cutoff,
            rolloff: -24,
        });
        // Spreading the oscillators re-detunes each one, so only on change.
        const setSpread = createChangeGuard((spread: number) =>
            synth.set({ oscillator: { spread } })
        );

        return createPoolProcessor(synth, [filter], (next) => {
            setSpread(next.detune);
            smoothTo(filter.frequency, next.cutoff);
            synth.set({
                envelope: { attack: next.attack, release: next.release },
            });
        });
    },
    preview: [
        [48, 55, 64, 71],
        [45, 52, 60, 67],
    ].flatMap((chord, index) =>
        chord.map((note) => ({
            note,
            time: index * 2.4,
            duration: 2,
            velocity: 0.7,
        }))
    ),
});
