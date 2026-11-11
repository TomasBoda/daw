import { createDrumPreview } from "./drums";
import { createHatParams, createHatProcessor } from "./hat";
import { defineInstrument } from "./instrument";

/** A tight, ticking hi-hat. */
export const ClosedHatInstrument = defineInstrument({
    type: "closed-hat",
    name: "Closed Hat",
    description: "Crisp, tight hi-hat",
    category: "drums",
    params: createHatParams(0.02, 0.3, 0.06),
    createProcessor: (values) => createHatProcessor(values, -17),
    // Eighths, louder on the beat.
    preview: createDrumPreview(
        Array.from({ length: 16 }, (_, index) => ({
            step: index * 2,
            velocity: index % 2 === 0 ? 0.9 : 0.55,
        }))
    ),
});
