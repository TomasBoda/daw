import { MAX_PAN, MIN_PAN } from "../constants";

export const clampPan = (pan: number) =>
    Math.min(Math.max(pan, MIN_PAN), MAX_PAN);
