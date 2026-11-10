import type { Track } from "./tracks";

/** The tempo the baked-in loops were made at, which new songs start on. */
export const DEFAULT_BPM = 120;
export const MIN_BPM = 30;
export const MAX_BPM = 300;
export const BEATS_PER_BAR = 4;

export const clampBpm = (bpm: number) =>
    Math.round(Math.min(Math.max(bpm, MIN_BPM), MAX_BPM));

export const getSecondsPerBeat = (bpm: number) => 60 / bpm;

export const getSecondsPerBar = (bpm: number) =>
    getSecondsPerBeat(bpm) * BEATS_PER_BAR;

/** A section of the timeline that repeats during playback, in seconds. */
export interface Loop {
    start: number;
    end: number;
}

export const MIN_LOOP_SECONDS = 0.25;

const MIN_TIMELINE_BARS = 32;
const TIMELINE_PADDING_BARS = 8;

/**
 * The timeline's default zoom. It doesn't change with the tempo, so audio keeps
 * its size when the grid does. Pinching zooms between the limits.
 */
export const DEFAULT_PIXELS_PER_SECOND = 48;
export const MIN_PIXELS_PER_SECOND = 4;
export const MAX_PIXELS_PER_SECOND = 480;

export const clampPixelsPerSecond = (pixelsPerSecond: number) =>
    Math.min(
        Math.max(pixelsPerSecond, MIN_PIXELS_PER_SECOND),
        MAX_PIXELS_PER_SECOND
    );

/** The bottom of the fader range is treated as silence. */
export const MIN_VOLUME_DB = -60;
export const MAX_VOLUME_DB = 6;

/** Converts a fader position in dB to a linear amplitude multiplier. */
export const volumeToGain = (volume: number) =>
    volume <= MIN_VOLUME_DB ? 0 : 10 ** (volume / 20);

export const snapToBeat = (seconds: number, bpm: number) => {
    const secondsPerBeat = getSecondsPerBeat(bpm);

    return Math.round(seconds / secondsPerBeat) * secondsPerBeat;
};

/**
 * Long enough for every region, with room to drag past the last one. Bars get
 * shorter as the tempo rises, which must not leave the loop past the end.
 */
export const getTimelineBars = (
    tracks: Track[],
    bpm: number,
    loop: Loop | null
) => {
    const secondsPerBar = getSecondsPerBar(bpm);
    const songEnd = Math.max(
        0,
        ...tracks.flatMap(({ regions }) =>
            regions.map(({ startTime, duration }) => startTime + duration)
        )
    );

    return Math.max(
        MIN_TIMELINE_BARS,
        Math.ceil(songEnd / secondsPerBar) + TIMELINE_PADDING_BARS,
        Math.ceil((loop?.end ?? 0) / secondsPerBar)
    );
};

export const formatBarsBeats = (seconds: number, bpm: number) => {
    const totalBeats = Math.floor(seconds / getSecondsPerBeat(bpm) + 1e-6);
    const bar = Math.floor(totalBeats / BEATS_PER_BAR) + 1;
    const beat = (totalBeats % BEATS_PER_BAR) + 1;

    return `${bar}.${beat}`;
};

export const formatClock = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainder = (seconds % 60).toFixed(2).padStart(5, "0");

    return `${String(minutes).padStart(2, "0")}:${remainder}`;
};

export const MIN_PAN = -1;
export const MAX_PAN = 1;

export const clampPan = (pan: number) =>
    Math.min(Math.max(pan, MIN_PAN), MAX_PAN);

/** "C" when centred, otherwise the side and how far, out of 100. */
export const formatPan = (pan: number) => {
    const amount = Math.round(pan * 100);

    if (amount === 0) {
        return "C";
    }

    return amount < 0 ? `L${-amount}` : `R${amount}`;
};

export const formatVolume = (volume: number) => {
    if (volume <= MIN_VOLUME_DB) {
        return "-∞ dB";
    }

    return `${volume > 0 ? "+" : ""}${volume.toFixed(1)} dB`;
};
