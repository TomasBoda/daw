import { FINE_DRAG_FACTOR } from "@/lib/constants";
import type { EffectParamSpec } from "@/lib/daw/effects/effect";
import { KeyboardEvent, PointerEvent, useRef } from "react";

/** Pixels of vertical drag for a full sweep of the knob. */
const FULL_SWEEP_PIXELS = 180;
const KEYBOARD_STEP = 0.01;
const SWEEP_DEGREES = 270;
/** The share of the circle's outline that the knob's arc covers. */
const ARC_LENGTH = (SWEEP_DEGREES / 360) * 100;

const toPosition = ({ min, max, scale }: EffectParamSpec, value: number) =>
    scale === "log"
        ? Math.log(value / min) / Math.log(max / min)
        : (value - min) / (max - min);

const fromPosition = (
    { min, max, scale, step }: EffectParamSpec,
    position: number
) => {
    const value =
        scale === "log"
            ? min * (max / min) ** position
            : min + (max - min) * position;

    return step
        ? Math.round(value / step) * step
        : Number(value.toPrecision(4));
};

const clampPosition = (position: number) => Math.min(Math.max(position, 0), 1);

interface EffectKnobProps {
    spec: EffectParamSpec;
    value: number;
    onChange: (value: number) => void;
}

export const EffectKnob = ({ spec, value, onChange }: EffectKnobProps) => {
    const drag = useRef({ y: 0, position: 0 });
    const position = toPosition(spec, value);

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { y: event.clientY, position };
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        const speed = event.shiftKey ? FINE_DRAG_FACTOR : 1;
        const nextPosition = clampPosition(
            drag.current.position +
                ((drag.current.y - event.clientY) / FULL_SWEEP_PIXELS) * speed
        );

        drag.current = { y: event.clientY, position: nextPosition };
        onChange(fromPosition(spec, nextPosition));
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
            // A knob that snaps moves by a whole step: a small turn would
            // snap straight back to where it was.
            onChange(
                spec.step
                    ? Math.min(
                          Math.max(value + direction * spec.step, spec.min),
                          spec.max
                      )
                    : fromPosition(
                          spec,
                          clampPosition(position + direction * KEYBOARD_STEP)
                      )
            );
        }
    };

    return (
        <div className="flex w-14 flex-col items-center gap-0.5 select-none">
            <span className="text-[10px] font-medium text-muted-foreground">
                {spec.label}
            </span>

            <div
                role="slider"
                tabIndex={0}
                aria-label={spec.label}
                aria-valuemin={spec.min}
                aria-valuemax={spec.max}
                aria-valuenow={value}
                aria-valuetext={spec.format(value)}
                title="Drag up or down. Shift for fine control, double-click to reset."
                className="cursor-ns-resize touch-none rounded-full outline-none"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onDoubleClick={() => onChange(spec.default)}
                onKeyDown={handleKeyDown}
            >
                <svg viewBox="0 0 40 40" className="size-10">
                    <circle
                        cx={20}
                        cy={20}
                        r={11.5}
                        className="fill-accent stroke-black/50"
                        strokeWidth={1}
                    />

                    <g
                        fill="none"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        transform="rotate(135 20 20)"
                    >
                        <circle
                            cx={20}
                            cy={20}
                            r={16}
                            pathLength={100}
                            strokeDasharray={`${ARC_LENGTH} 100`}
                            className="stroke-white/11"
                        />
                        <circle
                            cx={20}
                            cy={20}
                            r={16}
                            pathLength={100}
                            strokeDasharray={`${position * ARC_LENGTH} 100`}
                            className="stroke-foreground/90"
                        />
                    </g>

                    <line
                        x1={20}
                        y1={10.5}
                        x2={20}
                        y2={16}
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        className="stroke-foreground"
                        transform={`rotate(${position * SWEEP_DEGREES - SWEEP_DEGREES / 2} 20 20)`}
                    />
                </svg>
            </div>

            <span className="font-mono text-[10px] whitespace-nowrap text-foreground/85">
                {spec.format(value)}
            </span>
        </div>
    );
};
