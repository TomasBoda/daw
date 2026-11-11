import { useDaw } from "@/hooks/useDaw";
import { PIANO_ROLL_KEYS_WIDTH, PIANO_ROLL_ROW_HEIGHT } from "@/lib/constants";
import { HIGHEST_PITCH } from "@/lib/daw/midi";
import {
    getPlacedNotes,
    moveNotes,
    quantizeNotes,
    toRegionNotes,
    type PlacedNote,
} from "@/lib/daw/noteEdits";
import { getSecondsPerBeat } from "@/lib/daw/timeline";
import type { Track } from "@/lib/daw/tracks";
import { isTextEntry } from "@/lib/utils";
import {
    CSSProperties,
    MouseEvent,
    PointerEvent,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { PianoKeys } from "./PianoKeys";
import { PianoRollFollower } from "./PianoRollFollower";
import { PianoRollGrid } from "./PianoRollGrid";
import { PianoRollRuler } from "./PianoRollRuler";
import { PianoRollToolbar } from "./PianoRollToolbar";
import { useNoteGesture } from "./useNoteGesture";

/** Wider than the timeline's, so sixteenths are easy to hit: 80 px a beat at 120 BPM. */
const DEFAULT_PIXELS_PER_SECOND = 160;
const MIN_PIXELS_PER_SECOND = 16;
const MAX_PIXELS_PER_SECOND = 1600;
const ZOOM_SENSITIVITY = 0.01;
/** Sixteenth notes. */
const DEFAULT_DIVISION = 0.25;
/** The shortest a note can be resized to, in beats: a 128th note. */
const MIN_NOTE_BEATS = 1 / 32;
/** Where an empty track opens: middle C, in the middle of the view. */
const DEFAULT_CENTRE_PITCH = 60;
/** Room left of the first region when the piano roll opens. */
const OPENING_MARGIN = 24;

/** The pitch the piano roll opens centred on: its notes' middle, or middle C. */
const getCentrePitch = (notes: PlacedNote[]) => {
    if (notes.length === 0) {
        return DEFAULT_CENTRE_PITCH;
    }

    const pitches = notes.map(({ pitch }) => pitch);

    return Math.round((Math.min(...pitches) + Math.max(...pitches)) / 2);
};

interface PianoRollProps {
    track: Track;
}

/**
 * An instrument track's notes across the whole timeline, as Logic's Piano
 * Roll: a keyboard on the left, notes on a grid on the right. Double-click
 * to draw a note, into the region there or a new one. Pinch to zoom.
 */
export const PianoRoll = ({ track }: PianoRollProps) => {
    const {
        bpm,
        timelineSeconds,
        selectedNoteKeys,
        selectNotes,
        setRegionNotes,
        drawNote,
        deleteSelection,
        auditionNote,
        pianoRollRequest,
        selectedRegionId,
    } = useDaw();
    const [pixelsPerSecond, setPixelsPerSecond] = useState(
        DEFAULT_PIXELS_PER_SECOND
    );
    const [division, setDivision] = useState(DEFAULT_DIVISION);
    /** The length new notes take: the grid's, or the last one resized. */
    const [noteBeats, setNoteBeats] = useState(DEFAULT_DIVISION);
    const scrollerRef = useRef<HTMLDivElement>(null);
    const gridRef = useRef<HTMLDivElement>(null);
    const zoomRef = useRef(DEFAULT_PIXELS_PER_SECOND);
    const zoomAnchor = useRef<{ seconds: number; offset: number } | null>(null);
    /**
     * The last request to show a region that has been handled. Requests from
     * before the piano roll opened on this track are old news: the selected
     * region, which double-clicking also sets, is followed instead.
     */
    const shownRequest = useRef(pianoRollRequest?.count ?? null);
    /** The selected region last followed, to scroll only when it changes. */
    const shownRegionId = useRef<string | null>(null);

    const secondsPerBeat = getSecondsPerBeat(bpm);
    const gridSeconds = division * secondsPerBeat;
    const notes = getPlacedNotes(track, bpm);
    const selectedKeys = new Set(selectedNoteKeys);
    const selected = notes.filter(({ key }) => selectedKeys.has(key));
    // Read once, when the piano roll opens on the track.
    const [opening] = useState(() => ({
        centrePitch: getCentrePitch(notes),
        firstRegionStart: Math.min(
            ...track.regions.map(({ startTime }) => startTime)
        ),
    }));

    const audition = (pitch: number) => auditionNote(track.id, pitch);

    const snap = (seconds: number, event: { shiftKey: boolean }) =>
        event.shiftKey
            ? seconds
            : Math.round(seconds / gridSeconds) * gridSeconds;

    const commit = (edited: PlacedNote[], isCopy = false) => {
        const result = toRegionNotes(edited, bpm, isCopy);

        setRegionNotes(result.notes);
        selectNotes(result.keys);
    };

    const { shown, marquee, handlers } = useNoteGesture({
        gridRef,
        notes,
        selectedKeys,
        selectNotes,
        pixelsPerSecond,
        bpm,
        snap,
        minNoteSeconds: MIN_NOTE_BEATS * secondsPerBeat,
        commit: setRegionNotes,
        audition,
        onResized: (seconds) => setNoteBeats(seconds / secondsPerBeat),
    });

    // Opens on the track's notes, or middle C, and its first region.
    useLayoutEffect(() => {
        const scroller = scrollerRef.current;

        if (!scroller) {
            return;
        }

        scroller.scrollTop =
            (HIGHEST_PITCH - opening.centrePitch) * PIANO_ROLL_ROW_HEIGHT -
            scroller.clientHeight / 2;

        if (Number.isFinite(opening.firstRegionStart)) {
            scroller.scrollLeft = Math.max(
                opening.firstRegionStart * DEFAULT_PIXELS_PER_SECOND -
                    OPENING_MARGIN,
                0
            );
        }
    }, [opening]);

    // Follows the main selected region, as Logic's piano roll does: picking
    // a region on this track scrolls to it, centred on its notes, unless its
    // start is already in view. Double-clicking one always scrolls. After the
    // opening scroll above, so it wins when both apply.
    useLayoutEffect(() => {
        const scroller = scrollerRef.current;
        const request =
            pianoRollRequest && pianoRollRequest.count !== shownRequest.current
                ? pianoRollRequest
                : null;
        const isNewSelection = selectedRegionId !== shownRegionId.current;

        shownRequest.current = pianoRollRequest?.count ?? null;
        shownRegionId.current = selectedRegionId;

        const region = track.regions.find(
            ({ id }) => id === (request?.regionId ?? selectedRegionId)
        );

        if (!scroller || !region || (!request && !isNewSelection)) {
            return;
        }

        const left = region.startTime * zoomRef.current;
        const isInView =
            left >= scroller.scrollLeft &&
            left <
                scroller.scrollLeft +
                    scroller.clientWidth -
                    PIANO_ROLL_KEYS_WIDTH;

        if (!request && isInView) {
            return;
        }

        scroller.scrollLeft = Math.max(left - OPENING_MARGIN, 0);

        const regionNotes = notes.filter(
            (note) => note.region.id === region.id
        );

        if (regionNotes.length > 0) {
            scroller.scrollTop =
                (HIGHEST_PITCH - getCentrePitch(regionNotes)) *
                    PIANO_ROLL_ROW_HEIGHT -
                scroller.clientHeight / 2;
        }
    }, [pianoRollRequest, selectedRegionId, track, notes]);

    // Trackpad pinches zoom horizontally, keeping the spot under the fingers
    // in place, as on the timeline.
    useEffect(() => {
        const scroller = scrollerRef.current;

        if (!scroller) {
            return;
        }

        const zoomAt = (clientX: number, factor: number) => {
            const current = zoomRef.current;
            const next = Math.min(
                Math.max(current * factor, MIN_PIXELS_PER_SECOND),
                MAX_PIXELS_PER_SECOND
            );

            if (next === current) {
                return;
            }

            // The keyboard covers the scroller's left edge.
            const offset = Math.max(
                clientX -
                    scroller.getBoundingClientRect().left -
                    PIANO_ROLL_KEYS_WIDTH,
                0
            );

            zoomAnchor.current = {
                seconds: (scroller.scrollLeft + offset) / current,
                offset,
            };
            zoomRef.current = next;
            setPixelsPerSecond(next);
        };

        const handleWheel = (event: WheelEvent) => {
            if (!event.ctrlKey) {
                return;
            }

            event.preventDefault();
            zoomAt(event.clientX, Math.exp(-event.deltaY * ZOOM_SENSITIVITY));
        };

        let gestureScale = 1;

        const handleGestureStart = (event: Event) => {
            event.preventDefault();
            gestureScale = 1;
        };

        const handleGestureChange = (event: Event) => {
            const { scale, clientX } = event as Event & {
                scale: number;
                clientX: number;
            };

            event.preventDefault();
            zoomAt(clientX, scale / gestureScale);
            gestureScale = scale;
        };

        scroller.addEventListener("wheel", handleWheel, { passive: false });
        scroller.addEventListener("gesturestart", handleGestureStart);
        scroller.addEventListener("gesturechange", handleGestureChange);

        return () => {
            scroller.removeEventListener("wheel", handleWheel);
            scroller.removeEventListener("gesturestart", handleGestureStart);
            scroller.removeEventListener("gesturechange", handleGestureChange);
        };
    }, []);

    // Before paint, so the anchored spot never visibly jumps.
    useLayoutEffect(() => {
        const scroller = scrollerRef.current;
        const anchor = zoomAnchor.current;

        if (scroller && anchor) {
            scroller.scrollLeft =
                anchor.seconds * pixelsPerSecond - anchor.offset;
            zoomAnchor.current = null;
        }
    }, [pixelsPerSecond]);

    const quantize = () =>
        commit(
            quantizeNotes(selected.length > 0 ? selected : notes, gridSeconds)
        );

    // Logic's piano roll keys. Backspace and Delete are the app's, which
    // delete the selected notes while the piano roll is open.
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || isTextEntry(event.target)) {
                return;
            }

            const isCommand = event.metaKey || event.ctrlKey;
            const steps = event.shiftKey ? 12 : 1;

            if (isCommand && event.key.toLowerCase() === "a") {
                event.preventDefault();
                selectNotes(notes.map(({ key }) => key));
            } else if (isCommand || event.altKey) {
                return;
            } else if (event.key === "Escape") {
                selectNotes([]);
            } else if (event.key.toLowerCase() === "q" && !event.repeat) {
                quantize();
            } else if (selected.length === 0) {
                return;
            } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                // Also stops the page from scrolling.
                event.preventDefault();

                const moved = moveNotes(
                    selected,
                    0,
                    event.key === "ArrowUp" ? steps : -steps
                );

                commit(moved);
                audition(moved[moved.length - 1].pitch);
            } else if (
                event.key === "ArrowLeft" ||
                event.key === "ArrowRight"
            ) {
                event.preventDefault();
                commit(
                    moveNotes(
                        selected,
                        event.key === "ArrowLeft" ? -gridSeconds : gridSeconds,
                        0
                    )
                );
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => window.removeEventListener("keydown", handleKeyDown);
    });

    /** Draws a note where double-clicked: at the grid line left of the pointer. */
    const handleDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
        const grid = gridRef.current;

        if (!grid || (event.target as HTMLElement).closest("[data-note-key]")) {
            return;
        }

        const { left, top } = grid.getBoundingClientRect();
        const seconds = (event.clientX - left) / pixelsPerSecond;
        const pitch =
            HIGHEST_PITCH -
            Math.floor((event.clientY - top) / PIANO_ROLL_ROW_HEIGHT);
        const key = drawNote(
            track.id,
            event.shiftKey
                ? seconds
                : Math.floor(seconds / gridSeconds) * gridSeconds,
            pitch,
            noteBeats
        );

        if (key) {
            selectNotes([key]);
            audition(pitch);
        }
    };

    return (
        <div
            className="flex min-h-0 flex-1 flex-col"
            style={{ "--track": track.color } as CSSProperties}
        >
            <PianoRollToolbar
                track={track}
                notes={notes}
                selected={selected}
                division={division}
                onDivisionChange={(beats) => {
                    setDivision(beats);
                    setNoteBeats(beats);
                }}
                onVelocityChange={(velocity) =>
                    commit(
                        selected.map((placed) => ({
                            ...placed,
                            note: { ...placed.note, velocity: velocity / 127 },
                        }))
                    )
                }
                onQuantize={quantize}
                onDelete={deleteSelection}
            />

            <div className="relative min-h-0 flex-1">
                <div
                    ref={scrollerRef}
                    className="absolute inset-0 overflow-auto"
                >
                    <div className="flex w-max min-w-full">
                        <div
                            className="sticky left-0 z-30 shrink-0 border-r border-black/50 bg-surface"
                            style={{ width: PIANO_ROLL_KEYS_WIDTH }}
                        >
                            <div className="sticky top-0 z-10 h-6 border-b bg-surface shadow-[0_1px_0_oklch(0_0_0/0.3)]" />
                            <PianoKeys onPlay={audition} />
                        </div>

                        <div
                            className="flex shrink-0 flex-col"
                            style={{ width: timelineSeconds * pixelsPerSecond }}
                        >
                            <PianoRollRuler
                                track={track}
                                pixelsPerSecond={pixelsPerSecond}
                                snap={(seconds, event: PointerEvent) =>
                                    snap(seconds, event)
                                }
                            />
                            <PianoRollGrid
                                ref={gridRef}
                                track={track}
                                notes={shown}
                                selectedKeys={selectedKeys}
                                pixelsPerSecond={pixelsPerSecond}
                                gridSeconds={gridSeconds}
                                marquee={marquee}
                                onDoubleClick={handleDoubleClick}
                                {...handlers}
                            />
                        </div>
                    </div>
                </div>

                {notes.length === 0 && (
                    <p className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-popover/90 px-3 py-2 text-center text-[12px] text-muted-foreground ring-1 ring-white/8">
                        Double-click to draw a note
                    </p>
                )}
            </div>

            <PianoRollFollower
                scrollRef={scrollerRef}
                pixelsPerSecond={pixelsPerSecond}
            />
        </div>
    );
};
