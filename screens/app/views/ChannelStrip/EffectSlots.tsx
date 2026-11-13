import { useDawActions } from "@/hooks/useDaw";
import { DRAG_THRESHOLD } from "@/lib/constants";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";
import { PointerEvent, useRef, useState } from "react";
import { EffectMenu } from "../EffectView/EffectMenu";
import { EffectSlot } from "./EffectSlot";

/** A slot's height (h-5) plus the gap below it (gap-0.5). */
const SLOT_PITCH = 22;

interface SlotDrag {
    effectId: string;
    originY: number;
    /** Where the effect would land. Null until the pointer really moves. */
    targetIndex: number | null;
}

interface EffectSlotsProps {
    track: Track;
    /**
     * Whether the strips have an instrument slot above. The list then shows
     * one row fewer, so the fader keeps its height.
     */
    isBelowInstrument: boolean;
}

/** The strip's Audio FX list: click a slot to open it, drag to reorder. */
export const EffectSlots = ({ track, isBelowInstrument }: EffectSlotsProps) => {
    const { addEffect, moveEffect, openEffectWindow } = useDawActions();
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
                Math.abs(event.clientY - drag.originY) < DRAG_THRESHOLD)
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
                className={cn(
                    "relative flex w-full scrollbar-none flex-col gap-0.5 overflow-y-auto",
                    isBelowInstrument ? "h-17.5" : "h-23"
                )}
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
                    className="flex h-5 w-full shrink-0 items-center justify-center rounded-lg border border-dashed border-white/12 text-faint-foreground transition-colors hover:border-white/20 hover:bg-white/4 hover:text-foreground"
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
