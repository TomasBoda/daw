import { MAX_PAN, MIN_PAN, MIN_VOLUME_DB } from "../constants";

/** Converts a fader position in dB to a linear amplitude multiplier. */
export const volumeToGain = (volume: number) =>
    volume <= MIN_VOLUME_DB ? 0 : 10 ** (volume / 20);

export const clampPan = (pan: number) =>
    Math.min(Math.max(pan, MIN_PAN), MAX_PAN);
