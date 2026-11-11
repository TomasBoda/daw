import { usePlayheadFollow } from "@/hooks/usePlayheadFollow";
import { SIDEBAR_WIDTH } from "@/lib/constants";
import { RefObject } from "react";
import { usePixelsPerSecond } from "./ScaleContext";

interface PlayheadFollowerProps {
    scrollRef: RefObject<HTMLDivElement | null>;
}

/** Pages the timeline along with the playhead (`usePlayheadFollow`). */
export const PlayheadFollower = ({ scrollRef }: PlayheadFollowerProps) => {
    // The sidebar covers the left of the shared scroller.
    usePlayheadFollow(scrollRef, usePixelsPerSecond(), SIDEBAR_WIDTH);

    return null;
};
