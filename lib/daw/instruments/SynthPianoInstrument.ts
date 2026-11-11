import * as Tone from "tone";
import { formatNumber } from "../format";
import { createPoolProcessor, defineInstrument, timeParam } from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * A bright, piano-like FM tone: the modulator an octave up adds a hammer's
 * edge that fades fast, then the note dies away. Not a real acoustic piano,
 * which would need recorded samples.
 */
export const SynthPianoInstrument = defineInstrument({
    type: "synth-piano",
    name: "Synth Piano",
    description: "Bright FM piano",
    category: "keys",
    params: {
        brightness: {
            label: "Brightness",
            min: 0,
            max: 15,
            default: 5,
            format: formatNumber,
        },
        decay: timeParam("Decay", 0.5, 8, 3),
        release: timeParam("Release", 0.05, 3, 0.6),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.FMSynth,
            {
                harmonicity: 2,
                modulationIndex: values.brightness,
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
                    decay: 0.25,
                    sustain: 0.05,
                    release: 0.3,
                },
            },
            -2
        );

        return createPoolProcessor(synth, [], (next) =>
            synth.set({
                modulationIndex: next.brightness,
                envelope: { decay: next.decay, release: next.release },
            })
        );
    },
});
