import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { X } from "lucide-react";
import { PointerEvent, useRef, useState } from "react";
import { EffectBody, EffectTitleBar } from "./EffectView";

const FIRST_WINDOW_POSITION = { x: 280, y: 110 };
const CASCADE_OFFSET = 32;
const CASCADE_STEPS = 6;
/** How much of a window must stay on screen, so it can be dragged back. */
const MIN_VISIBLE_PIXELS = 80;

let windowsOpened = 0;

/** Offsets each new window, so it never lands exactly on an open one. */
const getNextWindowPosition = () => {
    const step = windowsOpened++ % CASCADE_STEPS;

    return {
        x: FIRST_WINDOW_POSITION.x + step * CASCADE_OFFSET,
        y: FIRST_WINDOW_POSITION.y + step * CASCADE_OFFSET,
    };
};

interface EffectWindowProps {
    track: Track;
    effect: EffectInstance;
    stackIndex: number;
}

const EffectWindow = ({ track, effect, stackIndex }: EffectWindowProps) => {
    const { openEffectWindow, closeEffectWindow } = useDaw();
    const [position, setPosition] = useState(getNextWindowPosition);
    const dragOffset = useRef({ x: 0, y: 0 });
    const { name } = getEffectDefinition(effect.type);

    const handleTitlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        dragOffset.current = {
            x: event.clientX - position.x,
            y: event.clientY - position.y,
        };
    };

    const handleTitlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        setPosition({
            x: Math.min(
                event.clientX - dragOffset.current.x,
                window.innerWidth - MIN_VISIBLE_PIXELS
            ),
            y: Math.min(
                Math.max(event.clientY - dragOffset.current.y, 0),
                window.innerHeight - MIN_VISIBLE_PIXELS
            ),
        });
    };

    return (
        <div
            role="dialog"
            aria-label={`${track.name} ${name}`}
            className="pointer-events-auto absolute overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-[0_18px_60px_oklch(0_0_0/0.55)] ring-1 ring-white/10"
            style={{ left: position.x, top: position.y, zIndex: stackIndex }}
            onPointerDownCapture={() => openEffectWindow(effect.id)}
        >
            <EffectTitleBar
                track={track}
                effect={effect}
                title={`${track.name} · ${name}`}
                className="cursor-grab touch-none rounded-t-lg active:cursor-grabbing"
                onPointerDown={handleTitlePointerDown}
                onPointerMove={handleTitlePointerMove}
            >
                <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Close ${name}`}
                    title="Close"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => closeEffectWindow(effect.id)}
                >
                    <X />
                </Button>
            </EffectTitleBar>

            <EffectBody track={track} effect={effect} />
        </div>
    );
};

export const EffectWindows = () => {
    const { tracks, openEffectIds } = useDaw();

    return (
        <div className="pointer-events-none fixed inset-0 isolate z-40 overflow-hidden">
            {tracks.flatMap((track) =>
                track.effects
                    .filter(({ id }) => openEffectIds.includes(id))
                    .map((effect) => (
                        <EffectWindow
                            key={effect.id}
                            track={track}
                            effect={effect}
                            stackIndex={openEffectIds.indexOf(effect.id)}
                        />
                    ))
            )}
        </div>
    );
};
