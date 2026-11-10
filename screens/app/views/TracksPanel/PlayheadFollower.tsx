import { useDaw, usePlayhead } from "@/hooks/useDaw";
import { SIDEBAR_WIDTH } from "@/lib/constants";
import { RefObject, useEffect, useRef } from "react";
import { usePixelsPerSecond } from "./ScaleContext";

const FOLLOW_MARGIN = 48;

interface PlayheadFollowerProps {
    scrollRef: RefObject<HTMLDivElement | null>;
}

/** Whether the playhead at `x` is in view, short of the right margin. */
const isInView = (scroller: HTMLDivElement, x: number) => {
    // The sidebar covers the left of the shared scroller, so the timeline
    // shows from `scrollLeft` onwards in its own coordinates.
    const visibleEnd =
        scroller.scrollLeft + scroller.clientWidth - SIDEBAR_WIDTH;

    return x >= scroller.scrollLeft && x <= visibleEnd - FOLLOW_MARGIN;
};

/**
 * Scrolls the timeline whenever the playhead leaves the visible area, like
 * Logic's Catch. Scrolling the playhead out of view stops this, so the user
 * can look around during playback. It catches up again once the playhead is
 * back in view, or when the transport changes or the playhead is moved.
 */
export const PlayheadFollower = ({ scrollRef }: PlayheadFollowerProps) => {
    const position = usePlayhead();
    const { transportState, getPlayhead } = useDaw();
    const pixelsPerSecond = usePixelsPerSecond();
    // Read, not depended on: zooming isn't a reason to jump to the playhead,
    // and would undo the zoom keeping the spot under the pointer in place.
    const zoomRef = useRef(pixelsPerSecond);
    const isFollowing = useRef(true);
    /** The last scroll position seen, to tell the user's scrolls from ours. */
    const knownScrollLeft = useRef(0);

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
                getPlayhead() * zoomRef.current
            );
        };

        scroller.addEventListener("scroll", handleScroll, { passive: true });

        return () => scroller.removeEventListener("scroll", handleScroll);
    }, [scrollRef, getPlayhead]);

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

        const x = position * zoomRef.current;

        // Outside playback, the playhead only moves when the user moves it.
        if (transportState !== "playing" || isInView(scroller, x)) {
            isFollowing.current = true;
        }

        if (isFollowing.current && !isInView(scroller, x)) {
            scroller.scrollLeft = Math.max(x - FOLLOW_MARGIN, 0);
            knownScrollLeft.current = scroller.scrollLeft;
        }
    }, [position, transportState, scrollRef]);

    return null;
};
