import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import type { EffectEditorProps } from "@/lib/daw/effects/effect";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { Power, X } from "lucide-react";
import { PointerEvent, useCallback, useRef, useState } from "react";
import { EffectKnob } from "./EffectKnob";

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

const DefaultEditor = ({ knobs }: EffectEditorProps) => (
    <div className="grid grid-cols-3 gap-x-3 gap-y-3">
        {Object.values(knobs)}
    </div>
);

interface EffectWindowProps {
    track: Track;
    effect: EffectInstance;
    stackIndex: number;
}

const EffectWindow = ({ track, effect, stackIndex }: EffectWindowProps) => {
    const {
        setEffectValue,
        toggleEffectBypass,
        openEffectWindow,
        closeEffectWindow,
        getEffectProcessor,
    } = useDaw();
    const [position, setPosition] = useState(getNextWindowPosition);
    const dragOffset = useRef({ x: 0, y: 0 });
    const definition = getEffectDefinition(effect.type);
    const Editor = definition.Editor ?? DefaultEditor;
    const getProcessor = useCallback(
        () => getEffectProcessor(effect.id),
        [getEffectProcessor, effect.id]
    );
    const knobs = Object.fromEntries(
        Object.entries(definition.params).map(([param, spec]) => [
            param,
            <EffectKnob
                key={param}
                spec={spec}
                value={effect.values[param]}
                onChange={(value) =>
                    setEffectValue(track.id, effect.id, param, value)
                }
            />,
        ])
    );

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
            aria-label={`${track.name} ${definition.name}`}
            className="pointer-events-auto absolute rounded-lg border bg-popover text-popover-foreground shadow-xl"
            style={{ left: position.x, top: position.y, zIndex: stackIndex }}
            onPointerDownCapture={() => openEffectWindow(effect.id)}
        >
            <div
                className="flex h-8 cursor-grab touch-none items-center gap-2 rounded-t-lg border-b bg-muted/50 px-1.5 select-none active:cursor-grabbing"
                onPointerDown={handleTitlePointerDown}
                onPointerMove={handleTitlePointerMove}
            >
                <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Bypass ${definition.name}`}
                    aria-pressed={effect.bypassed}
                    title="Bypass"
                    className={cn(!effect.bypassed && "text-sky-500")}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => toggleEffectBypass(track.id, effect.id)}
                >
                    <Power />
                </Button>
                <span className="flex-1 truncate text-center text-xs font-medium">
                    {track.name} · {definition.name}
                </span>
                <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Close ${definition.name}`}
                    title="Close"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => closeEffectWindow(effect.id)}
                >
                    <X />
                </Button>
            </div>

            <div className={cn("p-4", effect.bypassed && "opacity-50")}>
                <Editor
                    values={effect.values}
                    knobs={knobs}
                    getProcessor={getProcessor}
                />
            </div>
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
