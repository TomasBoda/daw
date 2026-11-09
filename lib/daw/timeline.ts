import type { Track } from "./tracks";

/** Both baked-in loops are exactly 4 bars long at this tempo. */
export const BPM = 120;
export const BEATS_PER_BAR = 4;
export const SECONDS_PER_BEAT = 60 / BPM;
export const SECONDS_PER_BAR = SECONDS_PER_BEAT * BEATS_PER_BAR;

/** A section of the timeline that repeats during playback, in seconds. */
export interface Loop {
    start: number;
    end: number;
}

export const MIN_LOOP_SECONDS = 0.25;

const MIN_TIMELINE_BARS = 32;
const TIMELINE_PADDING_BARS = 8;

export const PIXELS_PER_SECOND = 48;
export const PIXELS_PER_BEAT = SECONDS_PER_BEAT * PIXELS_PER_SECOND;
export const PIXELS_PER_BAR = SECONDS_PER_BAR * PIXELS_PER_SECOND;

/** The bottom of the fader range is treated as silence. */
export const MIN_VOLUME_DB = -60;
export const MAX_VOLUME_DB = 6;

/** Converts a fader position in dB to a linear amplitude multiplier. */
export const volumeToGain = (volume: number) =>
    volume <= MIN_VOLUME_DB ? 0 : 10 ** (volume / 20);

export const snapToBeat = (seconds: number) =>
    Math.round(seconds / SECONDS_PER_BEAT) * SECONDS_PER_BEAT;

/** Long enough for every region, with room to drag past the last one. */
export const getTimelineBars = (tracks: Track[]) => {
    const songEnd = Math.max(
        0,
        ...tracks.flatMap(({ regions }) =>
            regions.map(({ startTime, duration }) => startTime + duration)
        )
    );

    return Math.max(
        MIN_TIMELINE_BARS,
        Math.ceil(songEnd / SECONDS_PER_BAR) + TIMELINE_PADDING_BARS
    );
};

export const formatBarsBeats = (seconds: number) => {
    const totalBeats = Math.floor(seconds / SECONDS_PER_BEAT + 1e-6);
    const bar = Math.floor(totalBeats / BEATS_PER_BAR) + 1;
    const beat = (totalBeats % BEATS_PER_BAR) + 1;

    return `${bar}.${beat}`;
};

export const formatClock = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainder = (seconds % 60).toFixed(2).padStart(5, "0");

    return `${String(minutes).padStart(2, "0")}:${remainder}`;
};

export const formatVolume = (volume: number) => {
    if (volume <= MIN_VOLUME_DB) {
        return "-∞ dB";
    }

    return `${volume > 0 ? "+" : ""}${volume.toFixed(1)} dB`;
};
