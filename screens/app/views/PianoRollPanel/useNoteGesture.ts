import { DRAG_THRESHOLD, PIANO_ROLL_ROW_HEIGHT } from "@/lib/constants";
import { HIGHEST_PITCH } from "@/lib/daw/midi";
import {
    moveNotes,
    resizeNotes,
    toRegionNotes,
    type PlacedNote,
} from "@/lib/daw/noteEdits";
import type { MidiNote } from "@/lib/daw/tracks";
import { PointerEvent, RefObject, useRef, useState } from "react";

export type NoteEdge = "start" | "end";

/** A point in the grid's own pixels, which scroll with it. */
interface GridPoint {
    x: number;
    y: number;
}

type NoteGesture = (
    | {
          kind: "move";
          pressedKey: string;
          /** Alt-drag: the originals stay and copies land at the offset. */
          isCopy: boolean;
          deltaSeconds: number;
          deltaPitch: number;
      }
    | {
          kind: "resize";
          pressedKey: string;
          edge: NoteEdge;
          deltaSeconds: number;
      }
    | {
          kind: "marquee";
          origin: GridPoint;
          point: GridPoint;
          /** Kept selected throughout, as Cmd at the start adds to them. */
          baseKeys: string[];
      }
) & {
    /** Past the drag threshold, so it's a drag and no longer a click. */
    hasMoved: boolean;
};

interface Press {
    x: number;
    y: number;
    /**
     * A plain press on a note already among several selected keeps them all
     * for a drag. Released without moving, it selects just this note.
     */
    selectsAloneOnClick: boolean;
}

interface NoteGestureOptions {
    gridRef: RefObject<HTMLDivElement | null>;
    notes: PlacedNote[];
    selectedKeys: Set<string>;
    selectNotes: (keys: string[]) => void;
    pixelsPerSecond: number;
    bpm: number;
    /** Snaps a time to the grid, unless Shift is held. */
    snap: (seconds: number, event: PointerEvent) => number;
    /** The shortest a note can be resized to, in seconds. */
    minNoteSeconds: number;
    commit: (notes: Map<string, MidiNote[]>) => void;
    audition: (pitch: number) => void;
    /** Remembers a resized note's length, which new notes then take. */
    onResized: (seconds: number) => void;
}

const getRect = (a: GridPoint, b: GridPoint) => ({
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
});

/**
 * The piano roll's pointer gestures, as in Logic's: press a note to select it
 * (Cmd to add or take it out), drag it to move every selected note, Alt-drag
 * to copy them, drag an edge to resize them, and drag on empty space for a
 * selection rectangle. Moves and resizes snap to the grid unless Shift is
 * held. `shown` is the notes as they look mid-gesture.
 */
export const useNoteGesture = ({
    gridRef,
    notes,
    selectedKeys,
    selectNotes,
    pixelsPerSecond,
    bpm,
    snap,
    minNoteSeconds,
    commit,
    audition,
    onResized,
}: NoteGestureOptions) => {
    const [gesture, setGesture] = useState<NoteGesture | null>(null);
    const press = useRef<Press | null>(null);
    const selected = notes.filter(({ key }) => selectedKeys.has(key));

    const toGridPoint = (event: PointerEvent): GridPoint => {
        const rect = gridRef.current?.getBoundingClientRect();

        return {
            x: event.clientX - (rect?.left ?? 0),
            y: event.clientY - (rect?.top ?? 0),
        };
    };

    const getEdited = (current: NoteGesture | null) => {
        if (current?.kind === "move") {
            return moveNotes(
                selected,
                current.deltaSeconds,
                current.deltaPitch
            );
        }

        if (current?.kind === "resize") {
            return resizeNotes(
                selected,
                current.edge,
                current.deltaSeconds,
                minNoteSeconds
            );
        }

        return [];
    };

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        const target = event.target as HTMLElement;
        const key =
            target.closest<HTMLElement>("[data-note-key]")?.dataset.noteKey;
        const edge = target.dataset.noteEdge as NoteEdge | undefined;
        const isCommand = event.metaKey || event.ctrlKey;

        event.currentTarget.setPointerCapture(event.pointerId);
        press.current = {
            x: event.clientX,
            y: event.clientY,
            selectsAloneOnClick: false,
        };

        if (!key) {
            const baseKeys = isCommand ? [...selectedKeys] : [];
            const origin = toGridPoint(event);

            selectNotes(baseKeys);
            setGesture({
                kind: "marquee",
                origin,
                point: origin,
                baseKeys,
                hasMoved: false,
            });

            return;
        }

        const pressed = notes.find((note) => note.key === key);

        if (isCommand) {
            if (selectedKeys.has(key)) {
                // Taken out of the selection, so there's nothing to drag.
                selectNotes([...selectedKeys].filter((each) => each !== key));
                press.current = null;

                return;
            }

            selectNotes([...selectedKeys, key]);
        } else if (selectedKeys.has(key) && selectedKeys.size > 1) {
            press.current.selectsAloneOnClick = true;
        } else {
            selectNotes([key]);
        }

        if (pressed) {
            audition(pressed.pitch);
        }

        setGesture(
            edge
                ? {
                      kind: "resize",
                      pressedKey: key,
                      edge,
                      deltaSeconds: 0,
                      hasMoved: false,
                  }
                : {
                      kind: "move",
                      pressedKey: key,
                      isCopy: event.altKey,
                      deltaSeconds: 0,
                      deltaPitch: 0,
                      hasMoved: false,
                  }
        );
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const pressed = press.current;

        if (!pressed || !gesture) {
            return;
        }

        const deltaX = event.clientX - pressed.x;
        const deltaY = event.clientY - pressed.y;

        if (!gesture.hasMoved && Math.hypot(deltaX, deltaY) < DRAG_THRESHOLD) {
            return;
        }

        if (gesture.kind === "marquee") {
            const point = toGridPoint(event);
            const rect = getRect(gesture.origin, point);
            const hits = notes
                .filter(({ time, duration, pitch }) => {
                    const left = time * pixelsPerSecond;
                    const top = (HIGHEST_PITCH - pitch) * PIANO_ROLL_ROW_HEIGHT;

                    return (
                        left < rect.left + rect.width &&
                        left + duration * pixelsPerSecond > rect.left &&
                        top < rect.top + rect.height &&
                        top + PIANO_ROLL_ROW_HEIGHT > rect.top
                    );
                })
                .map(({ key }) => key);

            selectNotes([...new Set([...gesture.baseKeys, ...hits])]);
            setGesture({ ...gesture, point, hasMoved: true });

            return;
        }

        const note = notes.find(({ key }) => key === gesture.pressedKey);

        if (!note) {
            return;
        }

        if (gesture.kind === "resize") {
            const edgeTime =
                gesture.edge === "end" ? note.time + note.duration : note.time;

            setGesture({
                ...gesture,
                deltaSeconds:
                    snap(edgeTime + deltaX / pixelsPerSecond, event) - edgeTime,
                hasMoved: true,
            });

            return;
        }

        const next = {
            ...gesture,
            hasMoved: true,
            deltaSeconds:
                snap(note.time + deltaX / pixelsPerSecond, event) - note.time,
            deltaPitch: -Math.round(deltaY / PIANO_ROLL_ROW_HEIGHT),
        };
        const moved = getEdited(next).find(
            ({ key }) => key === gesture.pressedKey
        );
        const before = getEdited(gesture).find(
            ({ key }) => key === gesture.pressedKey
        );

        // Plays each new pitch the note is dragged to, as Logic does.
        if (moved && before && moved.pitch !== before.pitch) {
            audition(moved.pitch);
        }

        setGesture(next);
    };

    const handlePointerUp = () => {
        const pressed = press.current;

        press.current = null;
        setGesture(null);

        if (!pressed || !gesture || gesture.kind === "marquee") {
            return;
        }

        if (!gesture.hasMoved) {
            if (pressed.selectsAloneOnClick) {
                selectNotes([gesture.pressedKey]);
            }

            return;
        }

        const edited = getEdited(gesture);
        const isCopy = gesture.kind === "move" && gesture.isCopy;
        const result = toRegionNotes(edited, bpm, isCopy);

        commit(result.notes);
        selectNotes(result.keys);

        if (gesture.kind === "resize") {
            const resized = edited.find(
                ({ key }) => key === gesture.pressedKey
            );

            if (resized) {
                onResized(resized.duration);
            }
        }
    };

    const handlePointerCancel = () => {
        press.current = null;
        setGesture(null);
    };

    const edited = gesture?.hasMoved ? getEdited(gesture) : [];
    const isCopying = gesture?.kind === "move" && gesture.isCopy;
    const editedKeys = new Set(edited.map(({ key }) => key));

    return {
        /** The notes as drawn now: edited ones moved, copies beside originals. */
        shown: isCopying
            ? [
                  ...notes,
                  ...edited.map((note) => ({
                      ...note,
                      key: `${note.key}~copy`,
                  })),
              ]
            : notes.map((note) =>
                  editedKeys.has(note.key)
                      ? (edited.find(({ key }) => key === note.key) ?? note)
                      : note
              ),
        marquee:
            gesture?.kind === "marquee" && gesture.hasMoved
                ? getRect(gesture.origin, gesture.point)
                : null,
        isCopying,
        handlers: {
            onPointerDown: handlePointerDown,
            onPointerMove: handlePointerMove,
            onPointerUp: handlePointerUp,
            onPointerCancel: handlePointerCancel,
        },
    };
};
