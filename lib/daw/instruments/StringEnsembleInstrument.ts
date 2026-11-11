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
 * Five detuned sawtooths per note, swelling in and thickened by a chorus,
 * like a string machine's ensemble.
 */
export const StringEnsembleInstrument = defineInstrument({
    type: "string-ensemble",
    name: "String Ensemble",
    description: "Lush, swelling strings",
    category: "pads",
    params: {
        attack: timeParam("Attack", 0.05, 3, 0.6),
        release: timeParam("Release", 0.2, 4, 1.2),
        brightness: { ...cutoffParam(3200, 800, 9000), label: "Brightness" },
        ensemble: {
            label: "Ensemble",
            min: 10,
            max: 60,
            default: 30,
            format: (value) => `${Math.round(value)} ct`,
        },
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: {
                    type: "fatsawtooth",
                    count: 5,
                    spread: values.ensemble,
                },
                envelope: {
                    attack: values.attack,
                    decay: 0.3,
                    sustain: 0.9,
                    release: values.release,
                },
            },
            -3
        );
        const filter = new Tone.Filter({
            type: "lowpass",
            frequency: values.brightness,
        });
        const chorus = new Tone.Chorus({
            frequency: 1.5,
            delayTime: 3.5,
            depth: 0.5,
            wet: 0.4,
        }).start();
        // Spreading the oscillators re-detunes each one, so only on change.
        const setSpread = createChangeGuard((spread: number) =>
            synth.set({ oscillator: { spread } })
        );

        return createPoolProcessor(synth, [filter, chorus], (next) => {
            setSpread(next.ensemble);
            smoothTo(filter.frequency, next.brightness);
            synth.set({
                envelope: { attack: next.attack, release: next.release },
            });
        });
    },
});
