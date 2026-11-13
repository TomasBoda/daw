import { useDawActions } from "@/hooks/useDaw";
import { FINE_DRAG_FACTOR } from "@/lib/constants";
import { formatPan } from "@/lib/daw/format";
import { clampPan } from "@/lib/daw/mixer";
import { cn } from "@/lib/utils";
import { KeyboardEvent, PointerEvent, useRef } from "react";
import type { TrackControlProps } from "./types";

/** Pixels of vertical drag to go from the centre to one side. */
const PAN_DRAG_PIXELS = 60;
const PAN_KEYBOARD_STEP = 0.02;
/** How far the knob turns from the top for a hard pan, either way. */
const PAN_SWEEP_DEGREES = 135;
const PAN_KNOB_RADIUS = 7.5;

/** A point on a circle around the knob's centre, clockwise from the top. */
const getKnobPoint = (degrees: number, radius: number) => {
    const radians = (degrees * Math.PI) / 180;

    return [10 + radius * Math.sin(radians), 10 - radius * Math.cos(radians)];
};

const getArcPath = (fromDegrees: number, toDegrees: number) => {
    const [startX, startY] = getKnobPoint(fromDegrees, PAN_KNOB_RADIUS);
    const [endX, endY] = getKnobPoint(toDegrees, PAN_KNOB_RADIUS);
    const isLarge = Math.abs(toDegrees - fromDegrees) > 180 ? 1 : 0;
    const isClockwise = toDegrees > fromDegrees ? 1 : 0;

    return `M ${startX} ${startY} A ${PAN_KNOB_RADIUS} ${PAN_KNOB_RADIUS} 0 ${isLarge} ${isClockwise} ${endX} ${endY}`;
};

const roundPan = (pan: number) => Math.round(pan * 100) / 100;

interface PanKnobProps extends TrackControlProps {
    /** Sets the knob's size. The master gets an empty space this size. */
    className?: string;
}

/**
 * A bipolar knob: its arc grows from the top towards the side the track is
 * panned to. The master can't pan, so it keeps the space to stay aligned.
 */
export const PanKnob = ({ track, className }: PanKnobProps) => {
    const { setTrackPan } = useDawActions();
    const drag = useRef({ y: 0, pan: 0 });

    if (track.isMaster) {
        return <span aria-hidden className={cn("shrink-0", className)} />;
    }

    const angle = track.pan * PAN_SWEEP_DEGREES;
    const [lineStartX, lineStartY] = getKnobPoint(angle, 2);
    const [lineEndX, lineEndY] = getKnobPoint(angle, 6);

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { y: event.clientY, pan: track.pan };
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        const speed = event.shiftKey ? FINE_DRAG_FACTOR : 1;
        const pan =
            drag.current.pan +
            ((drag.current.y - event.clientY) / PAN_DRAG_PIXELS) * speed;

        drag.current = { y: event.clientY, pan: clampPan(pan) };
        setTrackPan(track.id, roundPan(drag.current.pan));
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const direction = {
            ArrowUp: 1,
            ArrowRight: 1,
            ArrowDown: -1,
            ArrowLeft: -1,
        }[event.key];

        if (direction) {
            event.preventDefault();
            setTrackPan(
                track.id,
                roundPan(track.pan + direction * PAN_KEYBOARD_STEP)
            );
        }
    };

    return (
        <div
            role="slider"
            tabIndex={0}
            aria-label={`${track.name} pan`}
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round(track.pan * 100)}
            aria-valuetext={formatPan(track.pan)}
            title={`Pan ${formatPan(track.pan)}. Drag up or down, Shift for fine control, double-click to centre.`}
            className={cn(
                "shrink-0 cursor-ns-resize touch-none rounded-full outline-none select-none",
                className
            )}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onDoubleClick={() => setTrackPan(track.id, 0)}
            onKeyDown={handleKeyDown}
        >
            <svg viewBox="0 0 20 20" className="size-full">
                <circle cx={10} cy={10} r={5.4} className="fill-accent" />
                <g fill="none" strokeWidth={2.2} strokeLinecap="round">
                    <path
                        d={getArcPath(-PAN_SWEEP_DEGREES, PAN_SWEEP_DEGREES)}
                        className="stroke-white/12"
                    />
                    {angle !== 0 && (
                        <path
                            d={getArcPath(0, angle)}
                            className="stroke-foreground/85"
                        />
                    )}
                </g>
                <line
                    x1={lineStartX}
                    y1={lineStartY}
                    x2={lineEndX}
                    y2={lineEndY}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    className="stroke-foreground"
                />
            </svg>
        </div>
    );
};
