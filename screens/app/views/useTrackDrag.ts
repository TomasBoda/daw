import { useDaw } from "@/hooks/useDaw";
import type { Track } from "@/lib/daw/tracks";
import { PointerEvent as ReactPointerEvent } from "react";
import { useReorderDrag } from "./useReorderDrag";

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

    return {
        drag: trackDrag,
        startDrag: (event: ReactPointerEvent, track: Track) => {
            if (!track.isMaster) {
                startDrag(event, track.id);
            }
        },
    };
};
