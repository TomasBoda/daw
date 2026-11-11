import { useDaw } from "@/hooks/useDaw";
import { isFromPortal } from "@/hooks/useReorderDrag";
import { PointerEvent, ReactNode, useRef, useState } from "react";

const FIRST_WINDOW_POSITION = { x: 280, y: 110 };
const CASCADE_OFFSET = 32;
const CASCADE_STEPS = 6;
/** How much of a window must stay on screen, so it can be dragged back. */
const MIN_VISIBLE_PIXELS = 80;

let windowsOpened = 0;

/** Offsets each new window, so it never lands exactly on an open one. */
const getNextWindowPosition = () => {
    const step = windowsOpened++ % CASCADE_STEPS;

    const x = FIRST_WINDOW_POSITION.x + step * CASCADE_OFFSET;
    const y = FIRST_WINDOW_POSITION.y + step * CASCADE_OFFSET;

    return { x, y };
};

interface FloatingWindowProps {
    /** The effect's or instrument's id, which keeps its place in the stack. */
    windowId: string;
    label: string;
    stackIndex: number;
    /** The handle the window is dragged by. Its own buttons keep their clicks. */
    titleBar: ReactNode;
    /** Where it first opens. Without it, windows cascade from the top left. */
    getInitialPosition?: () => { x: number; y: number };
    children: ReactNode;
}

/**
 * A floating editor, dragged by its title bar. Pressing anywhere in it brings
 * it to the front.
 */
export const FloatingWindow = ({
    windowId,
    label,
    stackIndex,
    titleBar,
    getInitialPosition = getNextWindowPosition,
    children,
}: FloatingWindowProps) => {
    const daw = useDaw();
    const [position, setPosition] = useState(getInitialPosition);
    const dragOffset = useRef({ x: 0, y: 0 });

    const handleTitlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        // A pick in a title bar's menu bubbles here from its portal, and
        // capturing the pointer would swallow the click.
        if (event.button !== 0 || isFromPortal(event)) return;

        event.currentTarget.setPointerCapture(event.pointerId);

        const x = event.clientX - position.x;
        const y = event.clientY - position.y;

        dragOffset.current = { x, y };
    };

    const handleTitlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;

        const x = Math.min(
            event.clientX - dragOffset.current.x,
            window.innerWidth - MIN_VISIBLE_PIXELS
        );

        const y = Math.min(
            Math.max(event.clientY - dragOffset.current.y, 0),
            window.innerHeight - MIN_VISIBLE_PIXELS
        );

        setPosition({ x, y });
    };

    return (
        <div
            role="dialog"
            aria-label={label}
            className="pointer-events-auto absolute overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-[0_18px_60px_oklch(0_0_0/0.55)] ring-1 ring-white/10"
            style={{ left: position.x, top: position.y, zIndex: stackIndex }}
            onPointerDownCapture={() => daw.openEffectWindow(windowId)}
        >
            <div
                className="cursor-grab touch-none rounded-t-lg active:cursor-grabbing"
                onPointerDown={handleTitlePointerDown}
                onPointerMove={handleTitlePointerMove}
            >
                {titleBar}
            </div>

            {children}
        </div>
    );
};
