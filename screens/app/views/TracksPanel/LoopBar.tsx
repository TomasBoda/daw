import { useDaw } from "@/hooks/useDaw";
import { DRAG_THRESHOLD, MIN_LOOP_SECONDS } from "@/lib/constants";
import type { Loop } from "@/lib/daw/timeline";
import { PointerEvent, useRef, useState } from "react";
import { getGridStyle } from "./grid";
import { usePixelsPerSecond } from "./ScaleContext";
import { useSnap } from "./useSnap";

/** Drag on empty strip creates a loop, drag on the loop moves it, click deletes it. */
export const LoopBar = () => {
    const { timelineSeconds, bpm, signature, loop, setLoop } = useDaw();
    const pixelsPerSecond = usePixelsPerSecond();
    const snap = useSnap();
    const [draft, setDraft] = useState<Loop | null>(null);
    const dragStart = useRef<{
        x: number;
        seconds: number;
        grabbedLoop: Loop | null;
    }>({ x: 0, seconds: 0, grabbedLoop: null });
    const shownLoop = draft ?? loop;

    const clampToTimeline = (seconds: number) =>
        Math.min(Math.max(seconds, 0), timelineSeconds);

    const getPointerSeconds = (event: PointerEvent<HTMLDivElement>) => {
        const { left } = event.currentTarget.getBoundingClientRect();

        return (event.clientX - left) / pixelsPerSecond;
    };

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        const seconds = getPointerSeconds(event);

        event.currentTarget.setPointerCapture(event.pointerId);
        dragStart.current = {
            x: event.clientX,
            seconds,
            grabbedLoop:
                loop && seconds >= loop.start && seconds <= loop.end
                    ? loop
                    : null,
        };
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (
            !event.currentTarget.hasPointerCapture(event.pointerId) ||
            (!draft &&
                Math.abs(event.clientX - dragStart.current.x) < DRAG_THRESHOLD)
        ) {
            return;
        }

        const { seconds, grabbedLoop } = dragStart.current;
        const pointerSeconds = getPointerSeconds(event);

        if (grabbedLoop) {
            const length = grabbedLoop.end - grabbedLoop.start;
            const start = Math.min(
                Math.max(
                    snap(grabbedLoop.start + pointerSeconds - seconds, event),
                    0
                ),
                timelineSeconds - length
            );

            setDraft({ start, end: start + length });

            return;
        }

        const from = clampToTimeline(snap(seconds, event));
        const to = clampToTimeline(snap(pointerSeconds, event));

        setDraft({ start: Math.min(from, to), end: Math.max(from, to) });
    };

    const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        const hasChanged =
            draft?.start !== loop?.start || draft?.end !== loop?.end;

        if (!draft) {
            // A press that never became a drag is a click on the loop.
            if (dragStart.current.grabbedLoop) {
                setLoop(null);
            }
        } else if (hasChanged && draft.end - draft.start >= MIN_LOOP_SECONDS) {
            setLoop(draft);
        }

        setDraft(null);
    };

    return (
        <div
            title="Drag to create a loop. Drag a loop to move it, click it to remove it"
            className="sticky top-0 z-20 h-3.5 shrink-0 cursor-pointer touch-none border-b bg-surface select-none"
            style={getGridStyle(bpm, signature, pixelsPerSecond)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => setDraft(null)}
        >
            {shownLoop && (
                <div
                    data-slot="loop"
                    className="absolute inset-y-0.5 cursor-grab rounded-xs bg-loop shadow-[inset_0_1px_0_oklch(1_0_0/0.35)] ring-1 ring-black/40 active:cursor-grabbing"
                    style={{
                        left: shownLoop.start * pixelsPerSecond,
                        width:
                            (shownLoop.end - shownLoop.start) * pixelsPerSecond,
                    }}
                />
            )}
        </div>
    );
};
