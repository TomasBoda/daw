import { useDaw } from "@/hooks/useDaw";
import { PointerEvent, useRef } from "react";
import {
    getBarPixels,
    getBarStep,
    getRulerTicksStyle,
    MIN_LABEL_SPACING,
} from "./grid";
import { Playhead } from "./Playhead";
import { usePixelsPerSecond } from "./ScaleContext";
import { useSnap } from "./useSnap";

/** Bar numbers. Pressing or dragging on it moves the playhead. */
export const TimelineRuler = () => {
    const {
        timelineBars,
        bpm,
        signature,
        seek,
        resume,
        pause,
        transportState,
    } = useDaw();
    const pixelsPerSecond = usePixelsPerSecond();
    const barPixels = getBarPixels(bpm, signature, pixelsPerSecond);
    // Numbers every bar, or every 2, 4… bars when bars get narrow.
    const labelStep = getBarStep(barPixels, MIN_LABEL_SPACING);
    const snap = useSnap();
    const shouldResume = useRef(false);

    const seekToPointer = (event: PointerEvent<HTMLDivElement>) => {
        const { left } = event.currentTarget.getBoundingClientRect();

        seek(snap((event.clientX - left) / pixelsPerSecond, event));
    };

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);

        // Stay silent during the scrub instead of restarting on every move.
        shouldResume.current = transportState === "playing";
        pause();
        seekToPointer(event);
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            seekToPointer(event);
        }
    };

    const handlePointerEnd = () => {
        if (shouldResume.current) {
            shouldResume.current = false;
            resume();
        }
    };

    return (
        <div
            className="sticky top-3.5 z-20 h-8 shrink-0 cursor-pointer touch-none border-b bg-surface select-none"
            style={getRulerTicksStyle(bpm, signature, pixelsPerSecond)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
        >
            {Array.from(
                { length: Math.ceil(timelineBars / labelStep) },
                (_, index) => index * labelStep
            ).map((bar) => (
                <span
                    key={bar}
                    className="absolute inset-y-0 flex items-start border-l border-white/14 pt-1.5 pl-1.5 font-mono text-[10px] leading-none text-muted-foreground"
                    style={{ left: bar * barPixels }}
                >
                    {/* A number with no room before the timeline's end would
                        stick out past it, so only its line is drawn. */}
                    {(timelineBars - bar) * barPixels >= MIN_LABEL_SPACING &&
                        bar + 1}
                </span>
            ))}

            <Playhead>
                <svg
                    aria-hidden
                    viewBox="0 0 11 13"
                    className="absolute top-0.5 left-1/2 h-3.25 w-2.75 -translate-x-1/2 drop-shadow-[0_1px_1px_oklch(0_0_0/0.7)]"
                >
                    <path
                        d="M1.5 0.5h8a1 1 0 0 1 1 1v6.2a1 1 0 0 1-.3.7L6.2 12.1a1 1 0 0 1-1.4 0L.8 8.4a1 1 0 0 1-.3-.7V1.5a1 1 0 0 1 1-1z"
                        className="fill-playhead"
                    />
                </svg>
            </Playhead>
        </div>
    );
};
