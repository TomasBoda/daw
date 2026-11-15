import * as Tone from "tone";
import { formatPercent, formatSeconds } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    mixParam,
    smoothTo,
} from "./effect";

const MAX_DELAY_SECONDS = 2;

export const FeedbackDelayEffect = defineEffect({
    type: "feedback-delay",
    name: "Feedback Delay",
    category: "delay",
    params: {
        time: {
            label: "Time",
            min: 0.01,
            max: MAX_DELAY_SECONDS,
            default: 0.375,
            scale: "log",
            format: formatSeconds,
        },
        feedback: {
            label: "Feedback",
            min: 0,
            // At 100% the echoes would never die away.
            max: 0.95,
            default: 0.35,
            format: formatPercent,
        },
        mix: mixParam(0.3),
    },
    createProcessor: (values) => {
        const delay = new Tone.FeedbackDelay({
            delayTime: values.time,
            feedback: values.feedback,
            maxDelay: MAX_DELAY_SECONDS,
            wet: values.mix,
        });

        return createSerialProcessor([delay], (next) => {
            smoothTo(delay.delayTime, next.time);
            smoothTo(delay.feedback, next.feedback);
            smoothTo(delay.wet, next.mix);
        });
    },
});
