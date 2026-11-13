import { usePlayhead } from "@/hooks/useDaw";
import { ReactNode } from "react";
import { usePixelsPerSecond } from "./ScaleContext";

interface PlayheadProps {
    children?: ReactNode;
}

export const Playhead = ({ children }: PlayheadProps) => {
    const position = usePlayhead();
    const pixelsPerSecond = usePixelsPerSecond();

    // Its own layer, so moving it every frame doesn't repaint the lanes: that
    // re-rasterised every waveform it crossed, which with a large song took
    // so much CPU that the audio thread starved and playback broke up.
    return (
        <div
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-px bg-playhead shadow-[0_0_0_0.5px_oklch(0_0_0/0.55)] will-change-transform"
            style={{
                transform: `translateX(${position * pixelsPerSecond}px)`,
            }}
        >
            {children}
        </div>
    );
};
