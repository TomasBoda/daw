import { useDaw, usePlayhead } from "@/hooks/useDaw";
import { RefObject, useEffect, useRef } from "react";

const FOLLOW_MARGIN = 48;

/**
 * Whether the playhead at `x` is in view, short of the right margin.
 * `coveredStart` is what covers the scroller's left edge, such as the track
 * headers, so the content shows from `scrollLeft` onwards in its own
 * coordinates.
 */
const isInView = (scroller: HTMLDivElement, x: number, coveredStart: number) =>
    x >= scroller.scrollLeft &&
    x <=
        scroller.scrollLeft +
            scroller.clientWidth -
            coveredStart -
            FOLLOW_MARGIN;

/**
 * Scrolls a timeline whenever the playhead leaves the visible area, like
 * Logic's Catch. Scrolling the playhead out of view stops this, so the user
 * can look around during playback. It catches up again once the playhead is
 * back in view, or when the transport changes or the playhead is moved.
 */
export const usePlayheadFollow = (
    scrollRef: RefObject<HTMLDivElement | null>,
    pixelsPerSecond: number,
    coveredStart: number
) => {
    const position = usePlayhead();
    const { transportState, getPlayhead } = useDaw();
    // Read, not depended on: zooming isn't a reason to jump to the playhead,
    // and would undo the zoom keeping the spot under the pointer in place.
    const zoomRef = useRef(pixelsPerSecond);
    const isFollowing = useRef(true);
    /** The last scroll position seen, to tell the user's scrolls from ours. */
    const knownScrollLeft = useRef(0);
    /**
     * What the playhead and transport were when last followed. Only a change
     * moves the view, so a view that just appeared keeps its own scroll, such
     * as the piano roll opening on a region.
     */
    const followed = useRef({ position, transportState });

    useEffect(() => {
        const scroller = scrollRef.current;

        if (!scroller) {
            return;
        }

        const handleScroll = () => {
            // Our own scrolling and vertical scrolls leave this unchanged.
            if (Math.abs(scroller.scrollLeft - knownScrollLeft.current) <= 1) {
                return;
            }

            knownScrollLeft.current = scroller.scrollLeft;
            isFollowing.current = isInView(
                scroller,
                getPlayhead() * zoomRef.current,
                coveredStart
            );
        };

        scroller.addEventListener("scroll", handleScroll, { passive: true });

        return () => scroller.removeEventListener("scroll", handleScroll);
    }, [scrollRef, getPlayhead, coveredStart]);

    useEffect(() => {
        zoomRef.current = pixelsPerSecond;
    }, [pixelsPerSecond]);

    // Declared first, so it runs before the effect below on the same render.
    useEffect(() => {
        isFollowing.current = true;
    }, [transportState]);

    useEffect(() => {
        const scroller = scrollRef.current;

        if (!scroller) {
            return;
        }

        const hasChanged =
            followed.current.position !== position ||
            followed.current.transportState !== transportState;

        followed.current = { position, transportState };

        if (!hasChanged) {
            return;
        }

        const x = position * zoomRef.current;

        // Outside playback, the playhead only moves when the user moves it.
        if (
            transportState !== "playing" ||
            isInView(scroller, x, coveredStart)
        ) {
            isFollowing.current = true;
        }

        if (isFollowing.current && !isInView(scroller, x, coveredStart)) {
            scroller.scrollLeft = Math.max(x - FOLLOW_MARGIN, 0);
            knownScrollLeft.current = scroller.scrollLeft;
        }
    }, [position, transportState, scrollRef, coveredStart]);
};
