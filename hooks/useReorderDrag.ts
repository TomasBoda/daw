import { PointerEvent as ReactPointerEvent, useState } from "react";

/** How far the pointer must travel before a press counts as a drag. */
const DRAG_THRESHOLD = 4;
/** Dragging this close to the list's visible ends scrolls it. */
const AUTO_SCROLL_EDGE = 32;
const AUTO_SCROLL_STEP = 12;

interface ReorderDrag {
    itemId: string;
    /** Where the item would land: before the item currently at this index. */
    targetIndex: number;
    /** Where to draw the drop line, in pixels along the list. */
    indicatorOffset: number;
}

interface ReorderDragOptions {
    /** "y" for a column, "x" for a row. */
    axis: "x" | "y";
    /** The landing index for a pointer at this client position. */
    getTargetIndex: (position: number) => number;
    /** The drop line's position for a landing index, along the list. */
    getIndicatorOffset: (targetIndex: number) => number;
    getScroller: () => HTMLElement | null;
    /** Pixels at each end of the scroller hidden by sticky content. */
    coveredStart?: number;
    coveredEnd?: number;
    onDrop: (itemId: string, targetIndex: number) => void;
}

/**
 * Whether a press came from a portal the item renders, such as an open menu.
 * React bubbles those through the item although they aren't inside it.
 */
export const isFromPortal = (event: ReactPointerEvent) =>
    !(event.currentTarget as Node).contains(event.target as Node);

/** Controls keep their own gestures. Only names and empty space drag. */
export const isControl = (target: EventTarget | null) => {
    const control =
        target instanceof Element
            ? target.closest("button, input, [role=slider], [data-slot=slider]")
            : null;

    return control !== null && !control.hasAttribute("data-track-name");
};

/**
 * Reorders a list by dragging its items. It listens on the window rather than
 * capturing the pointer, so the drag follows the pointer anywhere and a
 * double-click on a name still works. Escape cancels.
 */
export const useReorderDrag = ({
    axis,
    getTargetIndex,
    getIndicatorOffset,
    getScroller,
    coveredStart = 0,
    coveredEnd = 0,
    onDrop,
}: ReorderDragOptions) => {
    const [drag, setDrag] = useState<ReorderDrag | null>(null);

    const getPosition = (event: PointerEvent | ReactPointerEvent) =>
        axis === "y" ? event.clientY : event.clientX;

    const scrollNearEdges = (position: number) => {
        const scroller = getScroller();

        if (!scroller) {
            return;
        }

        const rect = scroller.getBoundingClientRect();
        const start = (axis === "y" ? rect.top : rect.left) + coveredStart;
        const end = (axis === "y" ? rect.bottom : rect.right) - coveredEnd;
        const step =
            position < start + AUTO_SCROLL_EDGE
                ? -AUTO_SCROLL_STEP
                : position > end - AUTO_SCROLL_EDGE
                  ? AUTO_SCROLL_STEP
                  : 0;

        if (axis === "y") {
            scroller.scrollTop += step;
        } else {
            scroller.scrollLeft += step;
        }
    };

    /** Call from the item's pointerdown. Ignores presses on controls. */
    const startDrag = (event: ReactPointerEvent, itemId: string) => {
        if (
            event.button !== 0 ||
            isControl(event.target) ||
            isFromPortal(event)
        ) {
            return;
        }

        const origin = getPosition(event);
        let targetIndex: number | null = null;

        const finish = (shouldDrop: boolean) => {
            window.removeEventListener("pointermove", handleMove);
            window.removeEventListener("pointerup", handleUp);
            window.removeEventListener("pointercancel", handleCancel);
            window.removeEventListener("keydown", handleKeyDown, true);
            document.body.style.cursor = "";

            if (shouldDrop && targetIndex !== null) {
                onDrop(itemId, targetIndex);
            }

            setDrag(null);
        };

        const handleMove = (moveEvent: PointerEvent) => {
            const position = getPosition(moveEvent);

            if (
                targetIndex === null &&
                Math.abs(position - origin) < DRAG_THRESHOLD
            ) {
                return;
            }

            document.body.style.cursor = "grabbing";
            scrollNearEdges(position);
            targetIndex = getTargetIndex(position);
            setDrag({
                itemId,
                targetIndex,
                indicatorOffset: getIndicatorOffset(targetIndex),
            });
        };

        const handleUp = () => finish(true);
        const handleCancel = () => finish(false);

        const handleKeyDown = (keyEvent: KeyboardEvent) => {
            if (keyEvent.key === "Escape" && targetIndex !== null) {
                keyEvent.stopPropagation();
                finish(false);
            }
        };

        window.addEventListener("pointermove", handleMove);
        window.addEventListener("pointerup", handleUp);
        window.addEventListener("pointercancel", handleCancel);
        window.addEventListener("keydown", handleKeyDown, true);
    };

    return { drag, startDrag };
};
