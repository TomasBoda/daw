import { usePlayheadFollow } from "@/hooks/usePlayheadFollow";
import { PIANO_ROLL_KEYS_WIDTH } from "@/lib/constants";
import { RefObject } from "react";

interface PianoRollFollowerProps {
    scrollRef: RefObject<HTMLDivElement | null>;
    pixelsPerSecond: number;
}

/**
 * Pages the piano roll along with the playhead, as the timeline does
 * (`usePlayheadFollow`): scrolling the playhead out of view lets the notes be
 * explored during playback.
 */
export const PianoRollFollower = ({
    scrollRef,
    pixelsPerSecond,
}: PianoRollFollowerProps) => {
    // The keyboard covers the left of the piano roll's scroller.
    usePlayheadFollow(scrollRef, pixelsPerSecond, PIANO_ROLL_KEYS_WIDTH);

    return null;
};
