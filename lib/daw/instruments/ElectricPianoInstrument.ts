import * as Tone from "tone";
import { formatNumber } from "../format";
import { createPoolProcessor, defineInstrument, timeParam } from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * Two-operator FM with the modulator on the carrier's pitch: a bright bark on
 * the strike that mellows as the modulation envelope falls, like a tine piano.
 */
export const ElectricPianoInstrument = defineInstrument({
    type: "electric-piano",
    name: "Electric Piano",
    description: "FM tine piano",
    category: "keys",
    params: {
        tone: {
            label: "Tone",
            min: 0,
            max: 20,
            default: 6,
            format: formatNumber,
        },
        decay: timeParam("Decay", 0.3, 8, 2.5),
        release: timeParam("Release", 0.05, 3, 0.5),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.FMSynth,
            {
                harmonicity: 1,
                modulationIndex: values.tone,
                oscillator: { type: "sine" },
                modulation: { type: "sine" },
                envelope: {
                    attack: 0.002,
                    decay: values.decay,
                    sustain: 0,
                    release: values.release,
                },
                modulationEnvelope: {
                    attack: 0.002,
                    decay: 0.4,
                    sustain: 0.1,
                    release: 0.4,
                },
            },
            -4
        );

        return createPoolProcessor(synth, [], (next) =>
            synth.set({
                modulationIndex: next.tone,
                envelope: { decay: next.decay, release: next.release },
            })
        );
    },
});
