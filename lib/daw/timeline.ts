import {
    BEATS_PER_BAR,
    MAX_BPM,
    MAX_PIXELS_PER_SECOND,
    MIN_BPM,
    MIN_PIXELS_PER_SECOND,
    MIN_TIMELINE_BARS,
    TIMELINE_PADDING_BARS,
} from "../constants";
import type { Track } from "./tracks";

/** A section of the timeline that repeats during playback, in seconds. */
export interface Loop {
    start: number;
    end: number;
}

export const clampBpm = (bpm: number) =>
    Math.round(Math.min(Math.max(bpm, MIN_BPM), MAX_BPM));

export const getSecondsPerBeat = (bpm: number) => 60 / bpm;

export const getSecondsPerBar = (bpm: number) =>
    getSecondsPerBeat(bpm) * BEATS_PER_BAR;

export const clampPixelsPerSecond = (pixelsPerSecond: number) =>
    Math.min(
        Math.max(pixelsPerSecond, MIN_PIXELS_PER_SECOND),
        MAX_PIXELS_PER_SECOND
    );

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
