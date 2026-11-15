import * as Tone from "tone";
import { formatMilliseconds, formatSeconds } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    mixParam,
    smoothTo,
} from "./effect";

/** Rebuilding the reverb is expensive, so wait for the knob to settle. */
const REBUILD_DELAY_MS = 150;

const params = {
    decay: {
        label: "Decay",
        min: 0.1,
        max: 20,
        default: 2.5,
        scale: "log" as const,
        format: formatSeconds,
    },
    preDelay: {
        label: "Pre-delay",
        min: 0.001,
        max: 0.5,
        default: 0.01,
        scale: "log" as const,
        format: formatMilliseconds,
    },
    mix: mixParam(0.3),
};

export const ReverbEffect = defineEffect({
    type: "reverb",
    name: "Reverb",
    category: "reverb",
    params,
    createProcessor: (values) => {
        const reverb = new Tone.Reverb({
            decay: values.decay,
            preDelay: values.preDelay,
            wet: values.mix,
        });

        let rebuildTimer: ReturnType<typeof setTimeout> | undefined;

        const processor = createSerialProcessor<keyof typeof params>(
            [reverb],
            (next) => {
                smoothTo(reverb.wet, next.mix);
                clearTimeout(rebuildTimer);

                rebuildTimer = setTimeout(() => {
                    if (reverb.decay !== next.decay) {
                        reverb.decay = next.decay;
                    }

                    if (reverb.preDelay !== next.preDelay) {
                        reverb.preDelay = next.preDelay;
                    }
                }, REBUILD_DELAY_MS);
            }
        );

        return {
            ...processor,
            // The impulse response is generated in the background.
            ready: reverb.ready,
            dispose: () => {
                clearTimeout(rebuildTimer);
                processor.dispose();
            },
        };
    },
});
