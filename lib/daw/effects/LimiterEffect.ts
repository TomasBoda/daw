import * as Tone from "tone";
import { formatDecibels, formatMilliseconds } from "../format";
import { createSerialProcessor, defineEffect, smoothTo } from "./effect";

/**
 * Web Audio compressors boost their output automatically, by 0.6 of the
 * reduction they apply at full scale (0.95 of the threshold at a 20:1 ratio).
 * Undoing that makes the threshold the real ceiling.
 */
const MAKEUP_GAIN_PER_THRESHOLD_DB = 0.6 * 0.95;

const getOutputGain = (threshold: number, output: number) =>
    Tone.dbToGain(threshold * MAKEUP_GAIN_PER_THRESHOLD_DB + output);

export const LimiterEffect = defineEffect({
    type: "limiter",
    name: "Limiter",
    params: {
        threshold: {
            label: "Threshold",
            min: -36,
            max: 0,
            default: -6,
            format: formatDecibels,
        },
        release: {
            label: "Release",
            min: 0.01,
            max: 1,
            default: 0.1,
            scale: "log",
            format: formatMilliseconds,
        },
        output: {
            label: "Output",
            min: -24,
            max: 12,
            default: 0,
            format: formatDecibels,
        },
    },
    createProcessor: (values) => {
        const limiter = new Tone.Compressor({
            threshold: values.threshold,
            release: values.release,
            attack: 0.001,
            ratio: 20,
            knee: 0,
        });

        const output = new Tone.Gain(
            getOutputGain(values.threshold, values.output)
        );

        return createSerialProcessor([limiter, output], (next) => {
            smoothTo(limiter.threshold, next.threshold);
            smoothTo(limiter.release, next.release);
            smoothTo(output.gain, getOutputGain(next.threshold, next.output));
        });
    },
});
