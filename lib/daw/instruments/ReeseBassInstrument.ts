import * as Tone from "tone";
import { smoothTo } from "../effects/effect";
import { formatNumber } from "../format";
import { BASS_PREVIEW } from "./AnalogBassInstrument";
import {
    createChangeGuard,
    createPoolProcessor,
    cutoffParam,
    defineInstrument,
} from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * Two slightly detuned sawtooths that phase against each other, filtered
 * dark: the moving bass of drum & bass.
 */
export const ReeseBassInstrument = defineInstrument({
    type: "reese-bass",
    name: "Reese Bass",
    description: "Detuned, phasing saws",
    category: "bass",
    params: {
        detune: {
            label: "Detune",
            min: 5,
            max: 60,
            default: 25,
            format: (value) => `${Math.round(value)} ct`,
        },
        cutoff: cutoffParam(700, 100, 4000),
        resonance: {
            label: "Resonance",
            min: 0.5,
            max: 10,
            default: 1,
            scale: "log",
            format: formatNumber,
        },
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: {
                    type: "fatsawtooth",
                    count: 2,
                    spread: values.detune,
                },
                envelope: {
                    attack: 0.01,
                    decay: 0.2,
                    sustain: 0.9,
                    release: 0.2,
                },
            },
            -3
        );
        const filter = new Tone.Filter({
            type: "lowpass",
            frequency: values.cutoff,
            Q: values.resonance,
            rolloff: -24,
        });
        // Spreading the oscillators re-detunes each one, so only on change.
        const setSpread = createChangeGuard((spread: number) =>
            synth.set({ oscillator: { spread } })
        );

        return createPoolProcessor(synth, [filter], (next) => {
            setSpread(next.detune);
            smoothTo(filter.frequency, next.cutoff);
            smoothTo(filter.Q, next.resonance);
        });
    },
    preview: BASS_PREVIEW.map((note) => ({ ...note, duration: 0.24 })),
});
