import { useDaw } from "@/hooks/useDaw";
import type { Track } from "@/lib/daw/tracks";
import { PointerEvent as ReactPointerEvent, useState } from "react";

/** How far the pointer must travel before a press counts as a drag. */
const DRAG_THRESHOLD = 4;
/** Dragging this close to the list's visible ends scrolls it. */
const AUTO_SCROLL_EDGE = 32;
const AUTO_SCROLL_STEP = 12;

export interface TrackDrag {
    trackId: string;
    /** Where the track would land, as in `moveTrack`. */
    targetIndex: number;
}

interface TrackDragOptions {
    /** "y" for a column of tracks, "x" for a row of strips. */
    axis: "x" | "y";
    /** Each track's height or width along the axis, in pixels. */
    itemSize: number;
    /** Where the first track starts along the axis, in client pixels. */
    getListStart: () => number;
    getScroller: () => HTMLElement | null;
    /** Pixels at each end of the scroller hidden by sticky content. */
    coveredStart?: number;
    coveredEnd?: number;
}

/** Controls keep their own gestures. Only names and empty space drag. */
const isControl = (target: EventTarget | null) => {
    const control =
        target instanceof Element
            ? target.closest("button, input, [role=slider], [data-slot=slider]")
            : null;

    return control !== null && !control.hasAttribute("data-track-name");
};

/**
 * Reorders tracks by dragging them along a list. It listens on the window
 * rather than capturing the pointer, so the drag follows the pointer anywhere
 * and a double-click on a name still renames. Escape cancels.
 */
export const useTrackDrag = ({
    axis,
    itemSize,
    getListStart,
    getScroller,
    coveredStart = 0,
    coveredEnd = 0,
}: TrackDragOptions) => {
    const { tracks, moveTrack } = useDaw();
    const [drag, setDrag] = useState<TrackDrag | null>(null);

    const getPosition = (event: PointerEvent | ReactPointerEvent) =>
        axis === "y" ? event.clientY : event.clientX;

    const getTargetIndex = (position: number) =>
        // Anywhere before the master, which always stays last.
        Math.min(
            Math.max(Math.round((position - getListStart()) / itemSize), 0),
            tracks.length - 1
        );

    const scrollNearEdges = (position: number) => {
        const scroller = getScroller();

        if (!scroller) {
            return;
        }

        const rect = scroller.getBoundingClientRect();
        const start = (axis === "y" ? rect.top : rect.left) + coveredStart;
        const end = (axis === "y" ? rect.bottom : rect.right) - coveredEnd;
        const step =
            position < start + AUTO_SCROLL_EDGE
                ? -AUTO_SCROLL_STEP
                : position > end - AUTO_SCROLL_EDGE
                  ? AUTO_SCROLL_STEP
                  : 0;

        if (axis === "y") {
            scroller.scrollTop += step;
        } else {
            scroller.scrollLeft += step;
        }
    };

    /** Call from the track's pointerdown. Ignores presses on controls. */
    const startDrag = (event: ReactPointerEvent, track: Track) => {
        if (event.button !== 0 || track.isMaster || isControl(event.target)) {
            return;
        }

        const origin = getPosition(event);
        let targetIndex: number | null = null;

        const finish = (shouldMove: boolean) => {
            window.removeEventListener("pointermove", handleMove);
            window.removeEventListener("pointerup", handleUp);
            window.removeEventListener("pointercancel", handleCancel);
            window.removeEventListener("keydown", handleKeyDown, true);
            document.body.style.cursor = "";

            if (shouldMove && targetIndex !== null) {
                moveTrack(track.id, targetIndex);
            }

            setDrag(null);
        };

        const handleMove = (moveEvent: PointerEvent) => {
            const position = getPosition(moveEvent);

            if (
                targetIndex === null &&
                Math.abs(position - origin) < DRAG_THRESHOLD
            ) {
                return;
            }

            document.body.style.cursor = "grabbing";
            scrollNearEdges(position);
            targetIndex = getTargetIndex(position);
            setDrag({ trackId: track.id, targetIndex });
        };

        const handleUp = () => finish(true);
        const handleCancel = () => finish(false);

        const handleKeyDown = (keyEvent: KeyboardEvent) => {
            if (keyEvent.key === "Escape" && targetIndex !== null) {
                keyEvent.stopPropagation();
                finish(false);
            }
        };

        window.addEventListener("pointermove", handleMove);
        window.addEventListener("pointerup", handleUp);
        window.addEventListener("pointercancel", handleCancel);
        window.addEventListener("keydown", handleKeyDown, true);
    };

    return { drag, startDrag };
};
