import { createDrumPreview } from "./drums";
import { createHatParams, createHatProcessor } from "./hat";
import { defineInstrument } from "./instrument";

/** A hi-hat left open to ring. */
export const OpenHatInstrument = defineInstrument({
    type: "open-hat",
    name: "Open Hat",
    description: "Ringing, open hi-hat",
    category: "drums",
    params: createHatParams(0.1, 1.5, 0.35),
    createProcessor: (values) => createHatProcessor(values, -17),
    // On every offbeat.
    preview: createDrumPreview([2, 6, 10, 14, 18, 22, 26, 30]),
});
