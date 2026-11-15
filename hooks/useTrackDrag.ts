import { useDaw, type TrackSelectMode } from "@/hooks/useDaw";
import type { Track } from "@/lib/daw/tracks";
import {
    PointerEvent as ReactPointerEvent,
    useCallback,
    useEffect,
    useRef,
} from "react";
import { isControl, isFromPortal, useReorderDrag } from "./useReorderDrag";

/**
 * How a press on a track header or channel strip changes the selection.
 * Cmd+click (Ctrl+click elsewhere) adds or removes the track, and Shift+click
 * selects every track from the main one to it. A press on one
 * of its controls or in its menus leaves a selection that holds it alone, so
 * the change can apply to every selected track. Anything else selects only
 * this track.
 */
export const getTrackSelectMode = (
    event: ReactPointerEvent
): TrackSelectMode => {
    // A pick in the track's own menu counts as one of its controls.
    if (isControl(event.target) || isFromPortal(event)) {
        return "keep";
    }

    if (event.shiftKey) {
        return "range";
    }

    return event.metaKey || event.ctrlKey ? "toggle" : "only";
};

interface TrackDrag {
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

/** Reorders tracks laid out at a fixed size, as the sidebar and mixer are. */
export const useTrackDrag = ({
    itemSize,
    getListStart,
    ...options
}: TrackDragOptions) => {
    const { tracks, moveTrack } = useDaw();
    const { drag, startDrag } = useReorderDrag({
        ...options,
        getTargetIndex: (position) =>
            // Anywhere before the master, which always stays last.
            Math.min(
                Math.max(Math.round((position - getListStart()) / itemSize), 0),
                tracks.length - 1
            ),
        getIndicatorOffset: (targetIndex) => targetIndex * itemSize,
        onDrop: moveTrack,
    });

    const trackDrag: TrackDrag | null = drag && {
        trackId: drag.itemId,
        targetIndex: drag.targetIndex,
    };
    const latestStartDrag = useRef(startDrag);

    useEffect(() => {
        latestStartDrag.current = startDrag;
    });

    // The same function on every render, so memoised rows and strips that
    // receive it don't re-render, while it still starts the latest drag.
    const startTrackDrag = useCallback(
        (event: ReactPointerEvent, track: Track) => {
            if (!track.isMaster) {
                latestStartDrag.current(event, track.id);
            }
        },
        []
    );

    return { drag: trackDrag, startDrag: startTrackDrag };
};
