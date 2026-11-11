import * as Tone from "tone";
import { formatNumber } from "../format";
import { createPoolProcessor, defineInstrument, timeParam } from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * A woody mallet: FM with the modulator at four times the note, struck hard
 * and gone in a blink, over a short-lived tone.
 */
export const MarimbaInstrument = defineInstrument({
    type: "marimba",
    name: "Marimba",
    description: "Woody mallet",
    category: "keys",
    params: {
        hardness: {
            label: "Hardness",
            min: 0,
            max: 10,
            default: 3,
            format: formatNumber,
        },
        decay: timeParam("Decay", 0.1, 2, 0.6),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.FMSynth,
            {
                harmonicity: 4,
                modulationIndex: values.hardness,
                oscillator: { type: "sine" },
                modulation: { type: "sine" },
                envelope: {
                    attack: 0.001,
                    decay: values.decay,
                    sustain: 0,
                    release: values.decay,
                },
                modulationEnvelope: {
                    attack: 0.001,
                    decay: 0.04,
                    sustain: 0,
                    release: 0.04,
                },
            },
            5
        );

        return createPoolProcessor(synth, [], (next) =>
            synth.set({
                modulationIndex: next.hardness,
                envelope: { decay: next.decay, release: next.decay },
            })
        );
    },
    preview: [72, 76, 79, 76, 74, 77, 81, 77, 72].map((note, index) => ({
        note,
        time: index * 0.18,
        duration: 0.15,
        velocity: 0.8,
    })),
});
