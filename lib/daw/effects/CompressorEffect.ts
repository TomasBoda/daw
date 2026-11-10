import * as Tone from "tone";
import { formatDecibels, formatMilliseconds, formatRatio } from "../format";
import { createSerialProcessor, defineEffect, smoothTo } from "./effect";

export const CompressorEffect = defineEffect({
    type: "compressor",
    name: "Compressor",
    params: {
        // Paired across two columns: level, timing, then character.
        threshold: {
            label: "Threshold",
            min: -60,
            max: 0,
            default: -24,
            format: formatDecibels,
        },
        ratio: {
            label: "Ratio",
            min: 1,
            max: 20,
            default: 4,
            scale: "log",
            format: formatRatio,
        },
        attack: {
            label: "Attack",
            min: 0.001,
            max: 0.5,
            default: 0.01,
            scale: "log",
            format: formatMilliseconds,
        },
        release: {
            label: "Release",
            min: 0.01,
            max: 1,
            default: 0.25,
            scale: "log",
            format: formatMilliseconds,
        },
        knee: {
            label: "Knee",
            min: 0,
            max: 40,
            default: 10,
            format: formatDecibels,
        },
        makeup: {
            label: "Makeup",
            min: 0,
            max: 24,
            default: 0,
            format: formatDecibels,
        },
    },
    createProcessor: (values) => {
        const compressor = new Tone.Compressor({
            threshold: values.threshold,
            ratio: values.ratio,
            knee: values.knee,
            attack: values.attack,
            release: values.release,
        });

        const makeup = new Tone.Gain(Tone.dbToGain(values.makeup));

        return createSerialProcessor([compressor, makeup], (next) => {
            smoothTo(compressor.threshold, next.threshold);
            smoothTo(compressor.ratio, next.ratio);
            smoothTo(compressor.knee, next.knee);
            smoothTo(compressor.attack, next.attack);
            smoothTo(compressor.release, next.release);
            smoothTo(makeup.gain, Tone.dbToGain(next.makeup));
        });
    },
});
