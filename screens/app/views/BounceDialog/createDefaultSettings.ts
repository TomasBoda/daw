import { BOUNCE_SAMPLE_RATES } from "@/lib/constants";
import type { BounceSettings } from "@/lib/daw/bounce";

export const createDefaultSettings = (sampleRate: number): BounceSettings => ({
    range: "song",
    format: "wav",
    wavBitDepth: 24,
    mp3Bitrate: 320,
    // The rate the song already plays at, so nothing is resampled.
    sampleRate: BOUNCE_SAMPLE_RATES.includes(sampleRate) ? sampleRate : 48000,
    includeTail: true,
    normalize: false,
});
