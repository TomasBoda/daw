import { useDawActions } from "@/hooks/useDaw";
import { MAX_VOLUME_DB, MIN_VOLUME_DB } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useEffect, useRef } from "react";

/** Where a level sits on the meter, on the same scale as the volume faders. */
const toPosition = (level: number) =>
    Math.min(
        Math.max((level - MIN_VOLUME_DB) / (MAX_VOLUME_DB - MIN_VOLUME_DB), 0),
        1
    );

const colorStops = `var(--meter-low) ${toPosition(-12) * 100}%, var(--meter-mid) ${toPosition(-3) * 100}%, var(--meter-high) ${toPosition(0) * 100}%`;

/**
 * Cuts the fill into LED-like segments. A mask, so it leaves the fill's
 * `clip-path`, which carries the level, alone.
 */
const getSegmentMask = (orientation: LevelMeterProps["orientation"]) =>
    `repeating-linear-gradient(to ${orientation === "vertical" ? "top" : "right"}, black 0 2px, transparent 2px 3px)`;

const getClipPath = (
    position: number,
    orientation: LevelMeterProps["orientation"]
) => {
    const hidden = (1 - position) * 100;

    return orientation === "vertical"
        ? `inset(${hidden}% 0 0 0)`
        : `inset(0 ${hidden}% 0 0)`;
};

interface LevelMeterProps {
    trackId: string;
    orientation?: "horizontal" | "vertical";
}

export const LevelMeter = ({
    trackId,
    orientation = "horizontal",
}: LevelMeterProps) => {
    const { getTrackLevel } = useDawActions();
    const fillRef = useRef<HTMLDivElement>(null);

    // Updates the element directly, to avoid a React render on every frame.
    useEffect(() => {
        let frame = 0;

        const draw = () => {
            if (fillRef.current) {
                fillRef.current.style.clipPath = getClipPath(
                    toPosition(getTrackLevel(trackId)),
                    orientation
                );
            }

            frame = requestAnimationFrame(draw);
        };

        frame = requestAnimationFrame(draw);

        return () => cancelAnimationFrame(frame);
    }, [getTrackLevel, trackId, orientation]);

    return (
        <div
            aria-hidden
            className={cn(
                "overflow-hidden rounded-[1px] bg-black/55 shadow-[inset_0_0_0_1px_oklch(1_0_0/0.06)]",
                orientation === "vertical" ? "w-2" : "h-0.75 w-full"
            )}
        >
            <div
                ref={fillRef}
                data-slot="level-meter-fill"
                className="size-full"
                style={{
                    backgroundImage: `linear-gradient(to ${orientation === "vertical" ? "top" : "right"}, ${colorStops})`,
                    maskImage: getSegmentMask(orientation),
                    clipPath: getClipPath(0, orientation),
                }}
            />
        </div>
    );
};
