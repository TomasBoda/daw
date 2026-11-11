import * as Tone from "tone";
import { formatNumber, formatRatio } from "../format";
import { createPoolProcessor, defineInstrument, timeParam } from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * FM with a modulator off the carrier's harmonics, which gives the clangy,
 * inharmonic partials of a bell, ringing out on a long decay.
 */
export const BellInstrument = defineInstrument({
    type: "bell",
    name: "FM Bell",
    description: "Inharmonic FM bell",
    category: "keys",
    params: {
        brightness: {
            label: "Brightness",
            min: 0,
            max: 30,
            default: 10,
            format: formatNumber,
        },
        ratio: {
            label: "Ratio",
            min: 1,
            max: 8,
            default: 3.5,
            step: 0.5,
            format: formatRatio,
        },
        decay: timeParam("Decay", 0.3, 10, 3),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.FMSynth,
            {
                harmonicity: values.ratio,
                modulationIndex: values.brightness,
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
                    decay: values.decay / 2,
                    sustain: 0,
                    release: values.decay / 2,
                },
            },
            3
        );

        return createPoolProcessor(synth, [], (next) =>
            synth.set({
                harmonicity: next.ratio,
                modulationIndex: next.brightness,
                envelope: { decay: next.decay, release: next.decay },
                modulationEnvelope: {
                    decay: next.decay / 2,
                    release: next.decay / 2,
                },
            })
        );
    },
    preview: [72, 76, 79, 84, 79].map((note, index) => ({
        note,
        time: index * 0.35,
        duration: 0.3,
        velocity: 0.7,
    })),
});
