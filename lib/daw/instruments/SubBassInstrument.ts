import * as Tone from "tone";
import { formatPercent } from "../format";
import { BASS_PREVIEW } from "./AnalogBassInstrument";
import {
    createChangeGuard,
    createPoolProcessor,
    defineInstrument,
    timeParam,
} from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * A pure low sine, with a touch of upper harmonics to taste so it still
 * carries on small speakers.
 */
export const SubBassInstrument = defineInstrument({
    type: "sub-bass",
    name: "Sub Bass",
    description: "Sine with a touch of harmonics",
    category: "bass",
    params: {
        harmonics: {
            label: "Harmonics",
            min: 0,
            max: 1,
            default: 0.2,
            format: formatPercent,
        },
        attack: timeParam("Attack", 0.002, 0.5, 0.005),
        release: timeParam("Release", 0.02, 2, 0.15),
    },
    createProcessor: (values) => {
        const getPartials = (harmonics: number) => [
            1,
            harmonics * 0.5,
            harmonics * 0.25,
        ];
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: {
                    type: "custom",
                    partials: getPartials(values.harmonics),
                },
                envelope: {
                    attack: values.attack,
                    decay: 0.1,
                    sustain: 1,
                    release: values.release,
                },
            },
            -6
        );
        // Setting partials rebuilds every voice's wave, so only on change.
        const setPartials = createChangeGuard((partials: number[]) =>
            synth.set({ oscillator: { partials } })
        );

        setPartials(getPartials(values.harmonics));

        return createPoolProcessor(synth, [], (next) => {
            setPartials(getPartials(next.harmonics));
            synth.set({
                envelope: { attack: next.attack, release: next.release },
            });
        });
    },
    preview: BASS_PREVIEW,
});
