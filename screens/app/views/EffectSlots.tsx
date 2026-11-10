import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDaw } from "@/hooks/useDaw";
import { EFFECTS, getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { ChevronsUpDown, Plus, Power } from "lucide-react";
import { PointerEvent, ReactNode, useRef, useState } from "react";

/** A slot's height (h-5) plus the gap below it (gap-0.5). */
const SLOT_PITCH = 22;
const REORDER_DRAG_THRESHOLD = 4;

interface EffectMenuProps {
    label: string;
    className: string;
    onSelect: (type: string) => void;
    /** When set, the menu also offers to empty the slot. */
    onRemove?: () => void;
    children: ReactNode;
}

export const EffectMenu = ({
    label,
    className,
    onSelect,
    onRemove,
    children,
}: EffectMenuProps) => (
    <DropdownMenu>
        <DropdownMenuTrigger
            aria-label={label}
            title={label}
            className={className}
        >
            {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            {onRemove && (
                <>
                    <DropdownMenuItem onClick={onRemove}>
                        No Effect
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                </>
            )}
            {EFFECTS.map(({ type, name }) => (
                <DropdownMenuItem key={type} onClick={() => onSelect(type)}>
                    {name}
                </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
    </DropdownMenu>
);

interface EffectSlotProps {
    track: Track;
    effect: EffectInstance;
    onDragStart: (event: PointerEvent<HTMLButtonElement>) => void;
    onDragMove: (event: PointerEvent<HTMLButtonElement>) => void;
    onDragEnd: () => void;
}

const EffectSlot = ({
    track,
    effect,
    onDragStart,
    onDragMove,
    onDragEnd,
}: EffectSlotProps) => {
    const { toggleEffectBypass, replaceEffect, removeEffect } = useDaw();
    const { name } = getEffectDefinition(effect.type);

    return (
        <div
            className={cn(
                "flex h-5 shrink-0 items-center rounded-[4px] text-[10px] font-semibold ring-1 transition-colors",
                effect.bypassed
                    ? "bg-white/[0.04] text-faint-foreground ring-white/[0.06]"
                    : "bg-primary/20 text-[oklch(0.9_0.06_293)] ring-primary/30 hover:bg-primary/26"
            )}
        >
            <button
                type="button"
                aria-label={`Bypass ${name}`}
                aria-pressed={effect.bypassed}
                title="Bypass"
                className="flex h-full w-4 shrink-0 items-center justify-center"
                onClick={() => toggleEffectBypass(track.id, effect.id)}
            >
                <Power className="size-2.5" />
            </button>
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
            <EffectMenu
                label={`Change ${name}`}
                className="flex h-full w-3.5 shrink-0 items-center justify-center"
                onSelect={(type) => replaceEffect(track.id, effect.id, type)}
                onRemove={() => removeEffect(track.id, effect.id)}
            >
                <ChevronsUpDown className="size-2.5" />
            </EffectMenu>
        </div>
    );
};

interface SlotDrag {
    effectId: string;
    originY: number;
    /** Where the effect would land. Null until the pointer really moves. */
    targetIndex: number | null;
}

interface EffectSlotsProps {
    track: Track;
}

export const EffectSlots = ({ track }: EffectSlotsProps) => {
    const { addEffect, moveEffect, openEffectWindow } = useDaw();
    const [drag, setDrag] = useState<SlotDrag | null>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const handleDragStart = (
        event: PointerEvent<HTMLButtonElement>,
        effectId: string
    ) => {
        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        setDrag({ effectId, originY: event.clientY, targetIndex: null });
    };

    const handleDragMove = (event: PointerEvent<HTMLButtonElement>) => {
        const list = listRef.current;

        if (
            !drag ||
            !list ||
            (drag.targetIndex === null &&
                Math.abs(event.clientY - drag.originY) < REORDER_DRAG_THRESHOLD)
        ) {
            return;
        }

        const offsetY =
            event.clientY - list.getBoundingClientRect().top + list.scrollTop;

        setDrag({
            ...drag,
            targetIndex: Math.min(
                Math.max(Math.round(offsetY / SLOT_PITCH), 0),
                track.effects.length
            ),
        });
    };

    const handleDragEnd = () => {
        if (drag?.targetIndex === null) {
            openEffectWindow(drag.effectId);
        } else if (drag) {
            moveEffect(track.id, drag.effectId, drag.targetIndex);
        }

        setDrag(null);
    };

    return (
        <div className="flex w-full flex-col gap-1">
            <span className="text-center text-[9px] font-semibold tracking-[0.16em] text-faint-foreground uppercase">
                Audio FX
            </span>

            <div
                ref={listRef}
                className="relative flex h-23 w-full scrollbar-none flex-col gap-0.5 overflow-y-auto"
            >
                {track.effects.map((effect) => (
                    <EffectSlot
                        key={effect.id}
                        track={track}
                        effect={effect}
                        onDragStart={(event) =>
                            handleDragStart(event, effect.id)
                        }
                        onDragMove={handleDragMove}
                        onDragEnd={handleDragEnd}
                    />
                ))}

                <EffectMenu
                    label={`Add effect to ${track.name}`}
                    className="flex h-5 w-full shrink-0 items-center justify-center rounded-[4px] border border-dashed border-white/12 text-faint-foreground transition-colors hover:border-white/20 hover:bg-white/[0.04] hover:text-foreground"
                    onSelect={(type) => addEffect(track.id, type)}
                >
                    <Plus className="size-3" />
                </EffectMenu>

                {drag?.targetIndex != null && (
                    <div
                        className="pointer-events-none absolute inset-x-0 h-0.5 rounded-full bg-primary shadow-[0_0_6px_var(--primary)]"
                        style={{ top: drag.targetIndex * SLOT_PITCH - 2 }}
                    />
                )}
            </div>
        </div>
    );
};
