import { cn } from "@/lib/utils";

export type TrimEdge = "start" | "end";

interface TrimHandleProps {
    edge: TrimEdge;
    /** Only audio stretches. A MIDI region's edges always trim. */
    canStretch: boolean;
}

/**
 * A region's edge, which trims it, or with Option held stretches audio. The
 * lanes mark Option with `data-stretch`, so the pointer shows which one a drag
 * does.
 */
export const TrimHandle = ({ edge, canStretch }: TrimHandleProps) => (
    <div
        data-trim-edge={edge}
        className={cn(
            "absolute inset-y-0 w-[min(8px,25%)] cursor-ew-resize transition-colors hover:bg-white/20",
            canStretch && "group-data-stretch/lanes:cursor-col-resize",
            edge === "start" ? "left-0" : "right-0"
        )}
    />
);
