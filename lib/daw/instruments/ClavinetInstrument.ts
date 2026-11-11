import * as Tone from "tone";
import { createPoolProcessor, defineInstrument, timeParam } from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * A thin pulse wave through a filter that bites on every note, for funky,
 * percussive comping.
 */
export const ClavinetInstrument = defineInstrument({
    type: "clavinet",
    name: "Clavinet",
    description: "Funky, percussive clav",
    category: "keys",
    params: {
        bite: {
            label: "Bite",
            min: 0,
            max: 6,
            default: 3.5,
            format: (value) => `${value.toFixed(1)} oct`,
        },
        decay: timeParam("Decay", 0.1, 2, 0.5),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.MonoSynth,
            {
                oscillator: { type: "pulse", width: 0.3 },
                filter: { type: "lowpass", rolloff: -12, Q: 4 },
                envelope: {
                    attack: 0.001,
                    decay: values.decay,
                    sustain: 0.2,
                    release: 0.05,
                },
                filterEnvelope: {
                    attack: 0.001,
                    decay: 0.15,
                    sustain: 0.3,
                    release: 0.05,
                    baseFrequency: 400,
                    octaves: values.bite,
                },
            },
            -16
        );

        return createPoolProcessor(synth, [], (next) =>
            synth.set({
                envelope: { decay: next.decay },
                filterEnvelope: { octaves: next.bite },
            })
        );
    },
    preview: [
        [60, 64, 67],
        [60, 64, 67],
        [58, 62, 65],
        [60, 64, 67],
    ].flatMap((chord, index) =>
        chord.map((note) => ({
            note,
            time: [0, 0.3, 0.75, 1.2][index],
            duration: 0.15,
            velocity: 0.85,
        }))
    ),
});
