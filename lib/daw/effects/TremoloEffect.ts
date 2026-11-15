import * as Tone from "tone";
import { formatDegrees, formatPercent, formatRate } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    mixParam,
    smoothTo,
} from "./effect";

export const TremoloEffect = defineEffect({
    type: "tremolo",
    name: "Tremolo",
    category: "modulation",
    params: {
        rate: {
            label: "Rate",
            min: 0.1,
            max: 20,
            default: 5,
            scale: "log",
            format: formatRate,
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
            default: 0,
            format: formatDegrees,
        },
        mix: mixParam(1),
    },
    createProcessor: (values) => {
        const tremolo = new Tone.Tremolo({
            frequency: values.rate,
            depth: values.depth,
            spread: values.spread,
            wet: values.mix,
        }).start();

        let spread = values.spread;

        return createSerialProcessor([tremolo], (next) => {
            smoothTo(tremolo.frequency, next.rate);
            smoothTo(tremolo.depth, next.depth);
            smoothTo(tremolo.wet, next.mix);

            if (spread !== next.spread) {
                spread = next.spread;
                tremolo.spread = spread;
            }
        });
    },
});
