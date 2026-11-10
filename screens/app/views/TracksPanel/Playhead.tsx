import { usePlayhead } from "@/hooks/useDaw";
import { ReactNode } from "react";
import { usePixelsPerSecond } from "./ScaleContext";

interface PlayheadProps {
    children?: ReactNode;
}

export const Playhead = ({ children }: PlayheadProps) => {
    const position = usePlayhead();
    const pixelsPerSecond = usePixelsPerSecond();

    return (
        <div
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-px bg-playhead shadow-[0_0_6px_oklch(1_0_0/0.45),0_0_1px_oklch(0_0_0/0.9)]"
            style={{
                transform: `translateX(${position * pixelsPerSecond}px)`,
            }}
        >
            {children}
        </div>
    );
};
