import { defineInstrument } from "./instrument";
import { createKickParams, createKickProcessor, KICK_PREVIEW } from "./kick";

const SETTINGS = {
    tune: 48,
    decay: 0.8,
    punch: 6,
    pitchDecay: 0.05,
    volume: -5,
};

/** A long, booming kick, after the classic drum machine. */
export const Kick808Instrument = defineInstrument({
    type: "808-kick",
    name: "808 Kick",
    description: "Long, booming sub kick",
    category: "drums",
    params: createKickParams(SETTINGS),
    createProcessor: (values) => createKickProcessor(SETTINGS, values),
    preview: KICK_PREVIEW,
});
