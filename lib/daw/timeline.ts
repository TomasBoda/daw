import {
    MAX_BPM,
    MAX_PIXELS_PER_SECOND,
    MAX_SIGNATURE_BEATS,
    MIN_BPM,
    MIN_PIXELS_PER_SECOND,
    MIN_TIMELINE_BARS,
    SIGNATURE_UNITS,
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

/**
 * How bars are counted: `beats` to a bar, each a note of 1/`unit`. So 3/4 is
 * three quarter notes, and 6/8 six eighth notes.
 */
export interface TimeSignature {
    beats: number;
    unit: number;
}

export const DEFAULT_SIGNATURE: TimeSignature = { beats: 4, unit: 4 };

/** Moves a signature to the nearest one the app counts in. */
export const clampSignature = ({
    beats,
    unit,
}: TimeSignature): TimeSignature => ({
    beats: Math.round(Math.min(Math.max(beats, 1), MAX_SIGNATURE_BEATS)),
    unit: SIGNATURE_UNITS.reduce((nearest, each) =>
        Math.abs(each - unit) < Math.abs(nearest - unit) ? each : nearest
    ),
});

/**
 * A quarter note. The tempo always counts quarter notes, as in Logic,
 * whatever the signature, and MIDI notes are measured in them, so neither
 * changes when the signature does.
 */
export const getSecondsPerBeat = (bpm: number) => 60 / bpm;

/**
 * One beat of the bar as the signature counts it, an eighth note in 6/8. The
 * grid, snapping and the click go by this.
 */
export const getSecondsPerBarBeat = (bpm: number, { unit }: TimeSignature) =>
    (getSecondsPerBeat(bpm) * 4) / unit;

export const getSecondsPerBar = (bpm: number, signature: TimeSignature) =>
    getSecondsPerBarBeat(bpm, signature) * signature.beats;

export const clampPixelsPerSecond = (pixelsPerSecond: number) =>
    Math.min(
        Math.max(pixelsPerSecond, MIN_PIXELS_PER_SECOND),
        MAX_PIXELS_PER_SECOND
    );

export const snapToBeat = (
    seconds: number,
    bpm: number,
    signature: TimeSignature
) => {
    const secondsPerBeat = getSecondsPerBarBeat(bpm, signature);

    return Math.round(seconds / secondsPerBeat) * secondsPerBeat;
};

/**
 * Long enough for every region, with room to drag past the last one. Bars get
 * shorter as the tempo rises or the signature shrinks, which must not leave
 * the loop past the end.
 */
export const getTimelineBars = (
    tracks: Track[],
    bpm: number,
    signature: TimeSignature,
    loop: Loop | null
) => {
    const secondsPerBar = getSecondsPerBar(bpm, signature);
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
