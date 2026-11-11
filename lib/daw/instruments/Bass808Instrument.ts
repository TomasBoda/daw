import * as Tone from "tone";
import { formatPercent } from "../format";
import {
    createChangeGuard,
    createPoolProcessor,
    defineInstrument,
    timeParam,
} from "./instrument";
import { VoicePool } from "./VoicePool";

/** Long notes, as an 808 bassline holds and slides between them. */
const PREVIEW = [36, 36, 43, 39, 36, 34].map((note, index) => ({
    note,
    time: [0, 0.6, 0.9, 1.5, 2.1, 2.4][index],
    duration: index === 5 ? 0.9 : 0.5,
    velocity: 0.9,
}));

/**
 * A long sine bass that drops in pitch as it starts, with drive for grit: the
 * hip-hop and trap staple.
 */
export const Bass808Instrument = defineInstrument({
    type: "808-bass",
    name: "808 Bass",
    description: "Booming sine bass with a pitch drop",
    category: "bass",
    params: {
        punch: {
            label: "Punch",
            min: 1,
            max: 4,
            default: 2,
            format: (value) => `${value.toFixed(1)}×`,
        },
        decay: timeParam("Decay", 0.3, 4, 1.5),
        drive: {
            label: "Drive",
            min: 0,
            max: 1,
            default: 0.3,
            format: formatPercent,
        },
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.MembraneSynth,
            {
                octaves: values.punch,
                pitchDecay: 0.06,
                oscillator: { type: "sine" },
                envelope: {
                    attack: 0.002,
                    decay: values.decay,
                    sustain: 0.25,
                    release: 0.3,
                },
            },
            1
        );
        const drive = new Tone.Distortion({
            distortion: values.drive,
            oversample: "2x",
        });
        // Setting the curve recomputes it, so only on change.
        const setDrive = createChangeGuard((amount: number) => {
            drive.distortion = amount;
        });

        return createPoolProcessor(synth, [drive], (next) => {
            setDrive(next.drive);
            synth.set({ octaves: next.punch, envelope: { decay: next.decay } });
        });
    },
    preview: PREVIEW,
});
