import * as Tone from "tone";
import { formatHertz } from "../format";
import {
    createDrumPreview,
    createDrumProcessor,
    DRUM_TUNE_KEY,
    getDrumFrequency,
} from "./drums";
import { defineInstrument, timeParam } from "./instrument";

/**
 * A tom: a short pitch sweep down to its note. It follows the key, with
 * middle C at its Tune knob, so a fill runs down the keyboard.
 */
export const TomInstrument = defineInstrument({
    type: "tom",
    name: "Tom",
    description: "Tunable tom, played across the keys",
    category: "drums",
    params: {
        tune: {
            label: "Tune",
            min: 60,
            max: 300,
            default: 130,
            scale: "log",
            format: formatHertz,
        },
        decay: timeParam("Decay", 0.1, 1.2, 0.45),
    },
    createProcessor: (values) => {
        const output = new Tone.Volume(-5);
        const tom = new Tone.MembraneSynth({
            octaves: 1.5,
            pitchDecay: 0.08,
            envelope: {
                attack: 0.001,
                decay: values.decay,
                sustain: 0,
                release: 0.05,
            },
        }).connect(output);
        let tune = values.tune;

        return createDrumProcessor({
            output,
            nodes: [tom, output],
            synths: [tom],
            strike: (pitch, time, velocity) =>
                tom.triggerAttack(
                    getDrumFrequency(tune, pitch),
                    time,
                    velocity
                ),
            update: (next) => {
                tune = next.tune;
                tom.envelope.decay = next.decay;
            },
        });
    },
    // A fill down the toms: high, middle, low.
    preview: createDrumPreview(
        [7, 7, 7, 3, 3, 3, -2, -2].map((offset, index) => ({
            step: index * 2,
            note: DRUM_TUNE_KEY + offset,
        }))
    ),
});
