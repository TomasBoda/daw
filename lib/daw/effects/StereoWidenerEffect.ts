import * as Tone from "tone";
import {
    createSerialProcessor,
    defineEffect,
    mixParam,
    smoothTo,
} from "./effect";

export const StereoWidenerEffect = defineEffect({
    type: "stereo-widener",
    name: "Stereo Widener",
    category: "imaging",
    params: {
        width: {
            label: "Width",
            min: 0,
            max: 1,
            // Tone treats 0.5 as "unchanged", so it is shown as 100%.
            default: 0.5,
            format: (value) => `${Math.round(value * 200)}%`,
        },
        mix: mixParam(1),
    },
    createProcessor: (values) => {
        const widener = new Tone.StereoWidener({
            width: values.width,
            wet: values.mix,
        });

        return createSerialProcessor([widener], (next) => {
            smoothTo(widener.width, next.width);
            smoothTo(widener.wet, next.mix);
        });
    },
});
