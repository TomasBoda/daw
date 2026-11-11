import {
    getContentStart,
    getNextRegionStart,
    getNoteTime,
    HIGHEST_PITCH,
    isNoteInRegion,
    LOWEST_PITCH,
} from "./midi";
import { getSecondsPerBeat } from "./timeline";
import {
    createId,
    getNoteKey,
    type MidiNote,
    type MidiRegion,
    type Track,
} from "./tracks";

/** Lets notes sit exactly on a region's edge despite rounding errors. */
const EPSILON = 1e-6;

/**
 * A note as the piano roll places it: on the timeline, in seconds. Edits work
 * on these, and `toRegionNotes` turns them back into beats.
 */
export interface PlacedNote {
    key: string;
    region: MidiRegion;
    note: MidiNote;
    pitch: number;
    /** When it starts on the timeline, in seconds. */
    time: number;
    /** Its length, in seconds. */
    duration: number;
    /**
     * The latest it can start: just before the next region, as its own
     * region grows to hold a note moved past its end.
     */
    latestTime: number;
}

/** Every note a track plays, which is every note the piano roll shows. */
export const getPlacedNotes = (track: Track, bpm: number): PlacedNote[] => {
    const secondsPerBeat = getSecondsPerBeat(bpm);

    return track.regions.flatMap((region) =>
        region.kind === "midi"
            ? region.notes
                  .filter((note) => isNoteInRegion(region, note, bpm))
                  .map((note) => ({
                      key: getNoteKey(region.id, note.id),
                      region,
                      note,
                      pitch: note.pitch,
                      time: getNoteTime(region, note, bpm),
                      duration: note.duration * secondsPerBeat,
                      latestTime: getNextRegionStart(region, track.regions),
                  }))
            : []
    );
};

/**
 * Moves notes by the same time and pitch, as far as every one can go: each
 * stays after its region's start, before the next region and inside the MIDI
 * range. A note moved past its region's end makes the region grow.
 */
export const moveNotes = (
    notes: PlacedNote[],
    deltaSeconds: number,
    deltaPitch: number
): PlacedNote[] => {
    if (notes.length === 0) {
        return notes;
    }

    const seconds = Math.min(
        Math.max(
            deltaSeconds,
            ...notes.map(({ region, time }) => region.startTime - time)
        ),
        ...notes.map(({ latestTime, time }) => latestTime - EPSILON * 10 - time)
    );
    const pitch = Math.min(
        Math.max(deltaPitch, ...notes.map((note) => LOWEST_PITCH - note.pitch)),
        ...notes.map((note) => HIGHEST_PITCH - note.pitch)
    );

    return notes.map((note) => ({
        ...note,
        time: note.time + seconds,
        pitch: note.pitch + pitch,
    }));
};

/**
 * Moves the same edge of every note by the same time, each within its own
 * bounds: a start stays inside its region and before its end, and no note
 * gets shorter than `minSeconds`. An end may run past its region, which then
 * grows to fit.
 */
export const resizeNotes = (
    notes: PlacedNote[],
    edge: "start" | "end",
    deltaSeconds: number,
    minSeconds: number
): PlacedNote[] =>
    notes.map((note) => {
        const end = note.time + note.duration;

        if (edge === "end") {
            return {
                ...note,
                duration: Math.max(note.duration + deltaSeconds, minSeconds),
            };
        }

        const time = Math.min(
            Math.max(note.time + deltaSeconds, note.region.startTime),
            end - minSeconds
        );

        return { ...note, time, duration: end - time };
    });

/** Moves each note's start to the nearest grid line, keeping its length. */
export const quantizeNotes = (
    notes: PlacedNote[],
    gridSeconds: number
): PlacedNote[] =>
    notes.map((note) => {
        const regionEnd = note.region.startTime + note.region.duration;
        const snapped = Math.round(note.time / gridSeconds) * gridSeconds;
        // A note that would leave its region takes the nearest line inside.
        const time =
            snapped < note.region.startTime - EPSILON
                ? snapped + gridSeconds
                : snapped >= regionEnd - EPSILON
                  ? snapped - gridSeconds
                  : snapped;

        return time >= note.region.startTime - EPSILON &&
            time < regionEnd - EPSILON
            ? { ...note, time }
            : note;
    });

/**
 * Turns edited notes back into each region's note list, in beats. With
 * `isCopy`, the edited notes are added as new ones beside the originals.
 * Returns the lists by region id, and the keys of the edited or added notes.
 */
export const toRegionNotes = (
    edited: PlacedNote[],
    bpm: number,
    isCopy = false
) => {
    const secondsPerBeat = getSecondsPerBeat(bpm);
    const byRegion = new Map<string, MidiNote[]>();
    const keys: string[] = [];

    for (const placed of edited) {
        const { region } = placed;
        const notes = byRegion.get(region.id) ?? [...region.notes];
        const note: MidiNote = {
            ...placed.note,
            id: isCopy ? createId("note") : placed.note.id,
            pitch: placed.pitch,
            start: (placed.time - getContentStart(region)) / secondsPerBeat,
            duration: placed.duration / secondsPerBeat,
        };

        if (isCopy) {
            notes.push(note);
        } else {
            notes[notes.findIndex(({ id }) => id === note.id)] = note;
        }

        byRegion.set(region.id, notes);
        keys.push(getNoteKey(region.id, note.id));
    }

    return { notes: byRegion, keys };
};

/** A note on the clipboard, placed relative to the first note copied. */
export interface CopiedNote {
    pitch: number;
    /** Beats after the earliest note copied. */
    offset: number;
    /** Its length, in beats. */
    duration: number;
    velocity: number;
}

/** Copies notes keeping their spacing, which survives a change of tempo. */
export const copyNotes = (notes: PlacedNote[], bpm: number): CopiedNote[] => {
    const secondsPerBeat = getSecondsPerBeat(bpm);
    const first = Math.min(...notes.map(({ time }) => time));

    return notes.map(({ pitch, time, note }) => ({
        pitch,
        offset: (time - first) / secondsPerBeat,
        duration: note.duration,
        velocity: note.velocity,
    }));
};
