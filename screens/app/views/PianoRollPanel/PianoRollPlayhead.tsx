import { usePlayhead } from "@/hooks/useDaw";

interface PianoRollPlayheadProps {
    pixelsPerSecond: number;
}

/** The playhead across the piano roll's ruler or notes. */
export const PianoRollPlayhead = ({
    pixelsPerSecond,
}: PianoRollPlayheadProps) => {
    const position = usePlayhead();

    // Its own layer, so moving it every frame doesn't repaint the notes.
    return (
        <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-px bg-playhead shadow-[0_0_6px_oklch(1_0_0/0.45),0_0_1px_oklch(0_0_0/0.9)] will-change-transform"
            style={{ transform: `translateX(${position * pixelsPerSecond}px)` }}
        />
    );
};
