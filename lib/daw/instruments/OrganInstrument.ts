import * as Tone from "tone";
import { formatPercent } from "../format";
import type { EffectParamSpec } from "../effects/effect";
import {
    createChangeGuard,
    createPoolProcessor,
    defineInstrument,
} from "./instrument";
import { VoicePool } from "./VoicePool";

const drawbar = (label: string, defaultValue: number): EffectParamSpec => ({
    label,
    min: 0,
    max: 1,
    default: defaultValue,
    format: formatPercent,
});

/**
 * Drawbars set the level of the first four harmonics, as a tonewheel organ's
 * do: 8' is the note itself, 4' an octave up, 2⅔' a twelfth and 2' two
 * octaves. Notes sound fully while held and stop almost at once.
 */
export const OrganInstrument = defineInstrument({
    type: "organ",
    name: "Drawbar Organ",
    description: "Four tonewheel drawbars",
    category: "keys",
    params: {
        fundamental: drawbar("8'", 1),
        octave: drawbar("4'", 0.6),
        twelfth: drawbar("2⅔'", 0.35),
        superOctave: drawbar("2'", 0.25),
    },
    createProcessor: (values) => {
        const getPartials = (next: typeof values) => [
            next.fundamental,
            next.octave,
            next.twelfth,
            next.superOctave,
        ];
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: { type: "custom", partials: getPartials(values) },
                envelope: {
                    attack: 0.005,
                    decay: 0,
                    sustain: 1,
                    release: 0.06,
                },
            },
            -14
        );
        // Setting partials rebuilds every voice's wave, so only on change.
        const setPartials = createChangeGuard((partials: number[]) =>
            synth.set({ oscillator: { partials } })
        );

        setPartials(getPartials(values));

        return createPoolProcessor(synth, [], (next) =>
            setPartials(getPartials(next))
        );
    },
});
