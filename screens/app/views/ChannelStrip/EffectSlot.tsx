import { useDawActions } from "@/hooks/useDaw";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { ChevronsUpDown, Power } from "lucide-react";
import { PointerEvent } from "react";
import { EffectMenu } from "../EffectView/EffectMenu";

interface SlotPowerButtonProps {
    track: Track;
    effect: EffectInstance;
    name: string;
}

const SlotPowerButton = ({ track, effect, name }: SlotPowerButtonProps) => {
    const { toggleEffectBypass } = useDawActions();

    const onPowerButtonClick = () => {
        toggleEffectBypass(track.id, effect.id);
    };

    return (
        <button
            type="button"
            aria-label={`Bypass ${name}`}
            aria-pressed={effect.bypassed}
            title="Bypass"
            className="flex h-full w-4 shrink-0 items-center justify-center"
            onClick={onPowerButtonClick}
        >
            <Power className="size-2.5" />
        </button>
    );
};

interface SlotNameButtonProps {
    name: string;
    onDragStart: (event: PointerEvent<HTMLButtonElement>) => void;
    onDragMove: (event: PointerEvent<HTMLButtonElement>) => void;
    onDragEnd: () => void;
}

const SlotNameButton = ({
    name,
    onDragStart,
    onDragMove,
    onDragEnd,
}: SlotNameButtonProps) => (
    <button
        type="button"
        title="Click to open, drag to reorder"
        className="h-full min-w-0 flex-1 cursor-pointer touch-none truncate text-left select-none"
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
    >
        {name}
    </button>
);

interface EffectSlotProps {
    track: Track;
    effect: EffectInstance;
    onDragStart: (event: PointerEvent<HTMLButtonElement>) => void;
    onDragMove: (event: PointerEvent<HTMLButtonElement>) => void;
    onDragEnd: () => void;
}

/** One effect in a channel strip: bypass, name to open or drag, and swap. */
export const EffectSlot = ({
    track,
    effect,
    onDragStart,
    onDragMove,
    onDragEnd,
}: EffectSlotProps) => {
    const { replaceEffect, removeEffect } = useDawActions();
    const definition = getEffectDefinition(effect.type);

    return (
        <div
            className={cn(
                "flex h-5 shrink-0 items-center rounded-sm text-[10px] font-medium ring-1 transition-colors ring-inset",
                effect.bypassed
                    ? "text-faint-foreground ring-white/7"
                    : "bg-white/9 text-foreground/90 ring-white/9 hover:bg-white/13"
            )}
        >
            <SlotPowerButton
                track={track}
                effect={effect}
                name={definition.name}
            />
            <SlotNameButton
                name={definition.name}
                onDragStart={onDragStart}
                onDragMove={onDragMove}
                onDragEnd={onDragEnd}
            />

            <EffectMenu
                label={`Change ${definition.name}`}
                className="flex h-full w-3.5 shrink-0 items-center justify-center"
                onSelect={(type) => replaceEffect(track.id, effect.id, type)}
                onRemove={() => removeEffect(track.id, effect.id)}
            >
                <ChevronsUpDown className="size-2.5" />
            </EffectMenu>
        </div>
    );
};
