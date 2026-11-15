import * as Tone from "tone";
import { formatMilliseconds, formatPercent } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    mixParam,
    smoothTo,
} from "./effect";

/**
 * Tone shifts downward by one semitone more than it is asked to. The value has
 * to stay negative for Tone to shift down, so -1 can't simply become 0.
 */
const toTonePitch = (pitch: number) =>
    pitch < 0 ? Math.min(pitch + 1, -1e-6) : pitch;

export const PitchShiftEffect = defineEffect({
    type: "pitch-shift",
    name: "Pitch Shift",
    category: "pitch",
    params: {
        pitch: {
            label: "Pitch",
            min: -24,
            max: 24,
            default: 0,
            step: 1,
            format: (value) => `${value > 0 ? "+" : ""}${value} st`,
        },
        window: {
            label: "Window",
            min: 0.01,
            max: 0.2,
            default: 0.1,
            scale: "log",
            format: formatMilliseconds,
        },
        delay: {
            label: "Delay",
            min: 0,
            max: 1,
            default: 0,
            format: formatMilliseconds,
        },
        feedback: {
            label: "Feedback",
            min: 0,
            max: 0.9,
            default: 0,
            format: formatPercent,
        },
        mix: mixParam(1),
    },
    createProcessor: (values) => {
        const shifter = new Tone.PitchShift({
            pitch: toTonePitch(values.pitch),
            windowSize: values.window,
            delayTime: values.delay,
            feedback: values.feedback,
            wet: values.mix,
        });

        return createSerialProcessor([shifter], (next) => {
            shifter.pitch = toTonePitch(next.pitch);
            shifter.windowSize = next.window;
            smoothTo(shifter.delayTime, next.delay);
            smoothTo(shifter.feedback, next.feedback);
            smoothTo(shifter.wet, next.mix);
        });
    },
});
