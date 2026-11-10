import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { X } from "lucide-react";
import { PointerEvent, useRef, useState } from "react";
import { EffectBody } from "../EffectView/EffectBody";
import { EffectTitleBar } from "../EffectView/EffectTitleBar";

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

interface CloseButtonProps {
    effectId: string;
    name: string;
}

const CloseButton = ({ effectId, name }: CloseButtonProps) => {
    const daw = useDaw();

    const onCloseButtonClick = () => {
        daw.closeEffectWindow(effectId);
    };

    return (
        <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Close ${name}`}
            title="Close"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onCloseButtonClick}
        >
            <X />
        </Button>
    );
};

interface EffectWindowProps {
    track: Track;
    effect: EffectInstance;
    stackIndex: number;
}

/** A floating editor for one effect, dragged by its title bar. */
export const EffectWindow = ({
    track,
    effect,
    stackIndex,
}: EffectWindowProps) => {
    const daw = useDaw();
    const [position, setPosition] = useState(getNextWindowPosition);
    const dragOffset = useRef({ x: 0, y: 0 });
    const { name } = getEffectDefinition(effect.type);

    const handleTitlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;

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
            aria-label={`${track.name} ${name}`}
            className="pointer-events-auto absolute overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-[0_18px_60px_oklch(0_0_0/0.55)] ring-1 ring-white/10"
            style={{ left: position.x, top: position.y, zIndex: stackIndex }}
            onPointerDownCapture={() => daw.openEffectWindow(effect.id)}
        >
            <EffectTitleBar
                track={track}
                effect={effect}
                title={`${track.name} · ${name}`}
                className="cursor-grab touch-none rounded-t-lg active:cursor-grabbing"
                onPointerDown={handleTitlePointerDown}
                onPointerMove={handleTitlePointerMove}
            >
                <CloseButton effectId={effect.id} name={name} />
            </EffectTitleBar>

            <EffectBody track={track} effect={effect} />
        </div>
    );
};
