import { useDaw } from "@/hooks/useDaw";
import { snapToBeat } from "@/lib/daw/timeline";
import { PointerEvent } from "react";

/** Snaps a time to the nearest beat, unless Shift is held. */
export const useSnap = () => {
    const { bpm, signature } = useDaw();

    return (seconds: number, event: PointerEvent) =>
        event.shiftKey ? seconds : snapToBeat(seconds, bpm, signature);
};
