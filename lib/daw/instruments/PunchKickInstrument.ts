import { defineInstrument } from "./instrument";
import { createKickParams, createKickProcessor, KICK_PREVIEW } from "./kick";

const SETTINGS = {
    tune: 55,
    decay: 0.35,
    punch: 4,
    pitchDecay: 0.025,
    volume: -5,
};

/** A short, tight kick that cuts through a mix, in the spirit of a 909. */
export const PunchKickInstrument = defineInstrument({
    type: "punch-kick",
    name: "Punch Kick",
    description: "Short, tight and punchy",
    category: "drums",
    params: createKickParams(SETTINGS),
    createProcessor: (values) => createKickProcessor(SETTINGS, values),
    preview: KICK_PREVIEW,
});
