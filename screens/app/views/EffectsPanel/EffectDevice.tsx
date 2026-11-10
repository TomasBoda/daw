import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { Trash2 } from "lucide-react";
import { PointerEvent } from "react";
import { EffectBody } from "../EffectView/EffectBody";
import { EffectTitleBar } from "../EffectView/EffectTitleBar";

interface EffectDeviceProps {
    track: Track;
    effect: EffectInstance;
    deviceRef: (element: HTMLDivElement | null) => void;
    isDragged: boolean;
    /** The title bar is the handle for dragging the effect along the chain. */
    onDragStart: (event: PointerEvent<HTMLDivElement>) => void;
}

/** One effect in the effects panel, with its full editor. */
export const EffectDevice = ({
    track,
    effect,
    deviceRef,
    isDragged,
    onDragStart,
}: EffectDeviceProps) => {
    const { removeEffect } = useDaw();
    const { name } = getEffectDefinition(effect.type);

    return (
        <div
            ref={deviceRef}
            role="group"
            aria-label={`${track.name} ${name}`}
            className={cn(
                "shrink-0 overflow-hidden rounded-lg bg-card text-card-foreground shadow-[0_2px_8px_oklch(0_0_0/0.35)] ring-1 ring-white/8 transition-opacity",
                isDragged && "opacity-45"
            )}
        >
            <EffectTitleBar
                track={track}
                effect={effect}
                title={name}
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={onDragStart}
            >
                <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Remove ${name}`}
                    title="Remove effect"
                    onClick={() => removeEffect(track.id, effect.id)}
                >
                    <Trash2 />
                </Button>
            </EffectTitleBar>

            <EffectBody track={track} effect={effect} />
        </div>
    );
};
