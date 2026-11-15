import {
    getSecondsPerBar,
    getSecondsPerBeat,
    type TimeSignature,
} from "./timeline";
import {
    createId,
    type MidiNote,
    type MidiRegion,
    type Region,
} from "./tracks";

/** Lets notes sit exactly on a region's edge despite rounding errors. */
const EPSILON = 1e-6;

export const LOWEST_PITCH = 0;
export const HIGHEST_PITCH = 127;
/** Logic's default for drawn notes, 100 of 127. */
export const DEFAULT_VELOCITY = 100 / 127;

/** Where the region's content starts on the timeline, in seconds. */
export const getContentStart = (region: MidiRegion) =>
    region.startTime - region.offset;

/** When a note starts on the timeline, in seconds. */
export const getNoteTime = (region: MidiRegion, note: MidiNote, bpm: number) =>
    getContentStart(region) + note.start * getSecondsPerBeat(bpm);

/** The timeline time, in seconds, as a beat of the region's content. */
export const toRegionBeats = (
    region: MidiRegion,
    seconds: number,
    bpm: number
) => (seconds - getContentStart(region)) / getSecondsPerBeat(bpm);

/**
 * Whether a note plays: only notes that start inside the region do, as notes
 * a trim left outside stay hidden, as in Logic.
 */
export const isNoteInRegion = (
    region: MidiRegion,
    note: MidiNote,
    bpm: number
) => {
    const time = getNoteTime(region, note, bpm);

    return (
        time >= region.startTime - EPSILON &&
        time < region.startTime + region.duration - EPSILON
    );
};

/** Whether a pitch falls on a black key. */
export const isBlackKey = (pitch: number) =>
    [1, 3, 6, 8, 10].includes(pitch % 12);

export const clampPitch = (pitch: number) =>
    Math.min(Math.max(Math.round(pitch), LOWEST_PITCH), HIGHEST_PITCH);

export const createNote = (
    note: Omit<MidiNote, "id" | "velocity"> &
        Partial<Pick<MidiNote, "velocity">>
): MidiNote => ({
    id: createId("note"),
    velocity: DEFAULT_VELOCITY,
    ...note,
});

/** An empty region for an instrument track, named after the track. */
export const createMidiRegion = (
    name: string,
    startTime: number,
    duration: number
): MidiRegion => ({
    kind: "midi",
    id: createId("region"),
    name,
    startTime,
    offset: 0,
    duration,
    notes: [],
});

/**
 * Where the next region on the track starts, which a region can grow up to.
 * Infinity when it's the last.
 */
export const getNextRegionStart = (region: Region, regions: Region[]) => {
    const end = region.startTime + region.duration;

    return Math.min(
        Infinity,
        ...regions
            .filter(({ id }) => id !== region.id)
            .map(({ startTime }) => startTime)
            .filter((startTime) => startTime >= end - EPSILON)
    );
};

/**
 * Grows a region so every note from its start up to the next region fits,
 * out to the next bar line but never into the next region. It never shrinks.
 */
export const fitRegionToNotes = (
    region: MidiRegion,
    others: Region[],
    bpm: number,
    signature: TimeSignature
): MidiRegion => {
    const secondsPerBeat = getSecondsPerBeat(bpm);
    const end = region.startTime + region.duration;
    const nextStart = getNextRegionStart(region, others);
    const notesEnd = Math.max(
        end,
        ...region.notes
            .filter((note) => {
                const time = getNoteTime(region, note, bpm);

                return (
                    time >= region.startTime - EPSILON &&
                    time < nextStart - EPSILON
                );
            })
            .map(
                (note) =>
                    getNoteTime(region, note, bpm) +
                    note.duration * secondsPerBeat
            )
    );

    if (notesEnd <= end + EPSILON) {
        return region;
    }

    const secondsPerBar = getSecondsPerBar(bpm, signature);
    const newEnd = Math.min(
        Math.ceil(notesEnd / secondsPerBar - EPSILON) * secondsPerBar,
        nextStart
    );

    return { ...region, duration: Math.max(newEnd, end) - region.startTime };
};

/**
 * The free span for a new region in the bar holding `seconds`: the whole bar,
 * less any part other regions take. Null when `seconds` itself is taken or
 * the span is too short to hold.
 */
export const findFreeBar = (
    regions: Region[],
    seconds: number,
    bpm: number,
    signature: TimeSignature,
    minDuration: number
) => {
    const secondsPerBar = getSecondsPerBar(bpm, signature);
    const barStart = Math.floor(seconds / secondsPerBar) * secondsPerBar;
    const start = Math.max(
        barStart,
        ...regions
            .map((region) => region.startTime + region.duration)
            .filter((end) => end <= seconds + EPSILON)
    );
    const end = Math.min(
        barStart + secondsPerBar,
        ...regions
            .map(({ startTime }) => startTime)
            .filter((startTime) => startTime > seconds - EPSILON)
    );
    const isTaken = regions.some(
        (region) =>
            seconds >= region.startTime - EPSILON &&
            seconds < region.startTime + region.duration - EPSILON
    );

    return isTaken || end - start < minDuration - EPSILON
        ? null
        : { startTime: start, duration: end - start };
};

/**
 * The MIDI region new notes at `seconds` go into: the one there, or else the
 * one just before, when it ends less than a bar earlier, which then grows to
 * hold them. Undefined when a new region is needed.
 */
export const findNoteRegion = (
    regions: Region[],
    seconds: number,
    bpm: number,
    signature: TimeSignature
): MidiRegion | undefined => {
    const midiRegions = regions.filter(
        (region): region is MidiRegion => region.kind === "midi"
    );
    const containing = midiRegions.find(
        (region) =>
            seconds >= region.startTime - EPSILON &&
            seconds < region.startTime + region.duration - EPSILON
    );

    if (containing) {
        return containing;
    }

    const before = regions
        .filter(
            (region) => region.startTime + region.duration <= seconds + EPSILON
        )
        .sort(
            (a, b) => b.startTime + b.duration - (a.startTime + a.duration)
        )[0];

    return before?.kind === "midi" &&
        seconds - (before.startTime + before.duration) <
            getSecondsPerBar(bpm, signature) - EPSILON
        ? before
        : undefined;
};
