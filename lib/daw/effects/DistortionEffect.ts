import * as Tone from "tone";
import { formatDecibels, formatPercent } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    mixParam,
    smoothTo,
} from "./effect";

export const DistortionEffect = defineEffect({
    type: "distortion",
    name: "Distortion",
    category: "distortion",
    params: {
        drive: {
            label: "Drive",
            min: 0,
            max: 1,
            default: 0.4,
            format: formatPercent,
        },
        output: {
            label: "Output",
            min: -36,
            max: 12,
            default: 0,
            format: formatDecibels,
        },
        mix: mixParam(1),
    },
    createProcessor: (values) => {
        const distortion = new Tone.Distortion({
            distortion: values.drive,
            oversample: "4x",
            wet: values.mix,
        });

        const output = new Tone.Gain(Tone.dbToGain(values.output));

        return createSerialProcessor([distortion, output], (next) => {
            // Setting this redraws the whole distortion curve.
            if (distortion.distortion !== next.drive) {
                distortion.distortion = next.drive;
            }

            smoothTo(distortion.wet, next.mix);
            smoothTo(output.gain, Tone.dbToGain(next.output));
        });
    },
});
