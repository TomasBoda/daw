import * as Tone from "tone";
import { smoothTo } from "../effects/effect";
import { formatPercent } from "../format";
import { createPoolProcessor, defineInstrument, timeParam } from "./instrument";
import { VoicePool } from "./VoicePool";

/** The first three formants of "oo" and of "ah", in Hz, which Vowel blends. */
const OO = [300, 870, 2240];
const AH = [730, 1090, 2440];
const FORMANT_GAINS = [1, 0.5, 0.25];

const getFormants = (vowel: number) =>
    OO.map((oo, index) => oo + (AH[index] - oo) * vowel);

/**
 * Detuned voices through three parallel band-passes at a vowel's formants,
 * so the pad sings "oo" through to "ah".
 */
export const ChoirPadInstrument = defineInstrument({
    type: "choir-pad",
    name: "Choir Pad",
    description: "Airy, vocal-like pad",
    category: "pads",
    params: {
        attack: timeParam("Attack", 0.1, 3, 0.8),
        release: timeParam("Release", 0.3, 5, 2),
        vowel: {
            label: "Vowel",
            min: 0,
            max: 1,
            default: 0.6,
            format: formatPercent,
        },
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: { type: "fatsawtooth", count: 3, spread: 18 },
                envelope: {
                    attack: values.attack,
                    decay: 0.3,
                    sustain: 0.9,
                    release: values.release,
                },
            },
            2
        );
        const output = new Tone.Gain();
        const formants = getFormants(values.vowel).map((frequency, index) => {
            const filter = new Tone.Filter({
                type: "bandpass",
                frequency,
                Q: 6,
            });
            const level = new Tone.Gain(FORMANT_GAINS[index]);

            synth.output.connect(filter);
            filter.connect(level);
            level.connect(output);

            return { filter, level };
        });

        return createPoolProcessor(
            synth,
            [],
            (next) => {
                getFormants(next.vowel).forEach((frequency, index) =>
                    smoothTo(formants[index].filter.frequency, frequency)
                );
                synth.set({
                    envelope: { attack: next.attack, release: next.release },
                });
            },
            {
                output,
                nodes: [
                    output,
                    ...formants.flatMap(({ filter, level }) => [filter, level]),
                ],
            }
        );
    },
    preview: [
        [57, 60, 64],
        [53, 57, 60],
    ].flatMap((chord, index) =>
        chord.map((note) => ({
            note,
            time: index * 2.2,
            duration: 1.8,
            velocity: 0.75,
        }))
    ),
});
