import * as Tone from "tone";
import { formatDegrees, formatPercent, formatRate } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    mixParam,
    smoothTo,
} from "./effect";

export const ChorusEffect = defineEffect({
    type: "chorus",
    name: "Chorus",
    category: "modulation",
    params: {
        rate: {
            label: "Rate",
            min: 0.1,
            max: 10,
            default: 1.5,
            scale: "log",
            format: formatRate,
        },
        delay: {
            label: "Delay",
            min: 2,
            max: 20,
            default: 3.5,
            format: (value) => `${value.toFixed(1)} ms`,
        },
        depth: {
            label: "Depth",
            min: 0,
            max: 1,
            default: 0.7,
            format: formatPercent,
        },
        spread: {
            label: "Spread",
            min: 0,
            max: 180,
            default: 180,
            format: formatDegrees,
        },
        mix: mixParam(0.5),
    },
    createProcessor: (values) => {
        const chorus = new Tone.Chorus({
            frequency: values.rate,
            delayTime: values.delay,
            depth: values.depth,
            spread: values.spread,
            wet: values.mix,
        }).start();

        let spread = values.spread;

        return createSerialProcessor([chorus], (next) => {
            smoothTo(chorus.frequency, next.rate);
            chorus.delayTime = next.delay;
            chorus.depth = next.depth;
            smoothTo(chorus.wet, next.mix);

            if (spread !== next.spread) {
                spread = next.spread;
                chorus.spread = spread;
            }
        });
    },
});
