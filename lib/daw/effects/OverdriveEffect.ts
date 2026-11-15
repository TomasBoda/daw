import * as Tone from "tone";
import { formatDecibels, formatHertz } from "../format";
import { defineEffect, mixParam, smoothTo } from "./effect";

const CURVE_LENGTH = 4096;

/** Rounds off peaks gradually, like an overdriven valve amp. */
const createSoftClip = (driveDb: number) => {
    const gain = Tone.dbToGain(driveDb);

    return (input: number) => Math.tanh(input * gain) / Math.tanh(gain);
};

/** Keeps the level roughly steady as more drive is added. */
const getLevelCompensation = (driveDb: number) =>
    Tone.dbToGain(driveDb) ** -0.5;

export const OverdriveEffect = defineEffect({
    type: "overdrive",
    name: "Overdrive",
    category: "distortion",
    params: {
        drive: {
            label: "Drive",
            min: 0,
            max: 36,
            default: 12,
            format: formatDecibels,
        },
        tone: {
            label: "Tone",
            min: 500,
            max: 16000,
            default: 4000,
            scale: "log",
            format: formatHertz,
        },
        output: {
            label: "Output",
            min: -24,
            max: 12,
            default: 0,
            format: formatDecibels,
        },
        mix: mixParam(1),
    },
    createProcessor: (values) => {
        const input = new Tone.Gain();
        const shaper = new Tone.WaveShaper(
            createSoftClip(values.drive),
            CURVE_LENGTH
        );

        const compensation = new Tone.Gain(getLevelCompensation(values.drive));

        const tone = new Tone.BiquadFilter({
            type: "lowpass",
            frequency: values.tone,
        });

        const dryWet = new Tone.CrossFade(values.mix);
        const output = new Tone.Gain(Tone.dbToGain(values.output));

        let drive = values.drive;

        shaper.oversample = "4x";
        input.connect(dryWet.a);
        input.chain(shaper, compensation, tone, dryWet.b);
        dryWet.connect(output);

        return {
            input,
            output,
            update: (next) => {
                // Setting this redraws the whole clipping curve.
                if (drive !== next.drive) {
                    drive = next.drive;
                    shaper.setMap(createSoftClip(drive), CURVE_LENGTH);
                    smoothTo(compensation.gain, getLevelCompensation(drive));
                }

                smoothTo(tone.frequency, next.tone);
                smoothTo(dryWet.fade, next.mix);
                smoothTo(output.gain, Tone.dbToGain(next.output));
            },
            dispose: () => {
                [input, shaper, compensation, tone, dryWet, output].forEach(
                    (node) => node.dispose()
                );
            },
        };
    },
});
