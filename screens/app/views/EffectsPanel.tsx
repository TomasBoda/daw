import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { Plus, Trash2 } from "lucide-react";
import { PointerEvent, useRef } from "react";
import { ChannelStrip } from "./BottomPanel";
import { EffectMenu } from "./EffectSlots";
import {
    EFFECT_BODY_HEIGHT,
    EFFECT_TITLE_HEIGHT,
    EffectBody,
    EffectTitleBar,
} from "./EffectView";
import { useReorderDrag } from "./useReorderDrag";

/** An effect with its top and bottom border. */
const DEVICE_HEIGHT = EFFECT_TITLE_HEIGHT + EFFECT_BODY_HEIGHT + 2;
/** The list's p-2 above and below, plus the panel's top border. */
const PANEL_HEIGHT = DEVICE_HEIGHT + 16 + 1;
/** The list's gap-2, which the drop line sits in the middle of. */
const DEVICE_GAP = 8;

interface EffectDeviceProps {
    track: Track;
    effect: EffectInstance;
    deviceRef: (element: HTMLDivElement | null) => void;
    isDragged: boolean;
    /** The title bar is the handle for dragging the effect along the chain. */
    onDragStart: (event: PointerEvent<HTMLDivElement>) => void;
}

const EffectDevice = ({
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

/** Every effect of the selected track side by side, in chain order. */
export const EffectsPanel = () => {
    const { tracks, selectedTrackId, addEffect, moveEffect } = useDaw();
    const track = tracks.find(({ id }) => id === selectedTrackId);
    const listRef = useRef<HTMLDivElement>(null);
    const deviceElements = useRef(new Map<string, HTMLDivElement>());

    // In chain order. Effects differ in width, so positions are measured.
    const getDevices = () =>
        (track?.effects ?? []).flatMap(({ id }) => {
            const element = deviceElements.current.get(id);

            return element ? [element] : [];
        });

    const { drag, startDrag } = useReorderDrag({
        axis: "x",
        // Lands before the first effect whose middle is right of the pointer.
        getTargetIndex: (position) =>
            getDevices().filter((device) => {
                const { left, width } = device.getBoundingClientRect();

                return left + width / 2 < position;
            }).length,
        getIndicatorOffset: (targetIndex) => {
            const devices = getDevices();
            const next = devices[targetIndex];
            const last = devices[devices.length - 1];

            if (next) {
                return next.offsetLeft - DEVICE_GAP / 2;
            }

            return last
                ? last.offsetLeft + last.offsetWidth + DEVICE_GAP / 2
                : 0;
        },
        getScroller: () => listRef.current,
        onDrop: (effectId, targetIndex) => {
            if (track) {
                moveEffect(track.id, effectId, targetIndex);
            }
        },
    });

    return (
        <div
            className="flex w-full shrink-0 border-t border-black/50 bg-surface shadow-[inset_0_1px_0_oklch(1_0_0/0.04)]"
            style={{ height: PANEL_HEIGHT }}
        >
            {track ? (
                <ChannelStrip track={track} isInEffectsPanel />
            ) : (
                // Keeps the strip's place, so the panel doesn't jump on select.
                <div className="w-24 shrink-0 border-r border-black/40" />
            )}

            {track ? (
                <div
                    ref={listRef}
                    className="relative flex min-w-0 flex-1 gap-2 overflow-x-auto overflow-y-hidden p-2"
                >
                    {track.effects.map((effect) => (
                        <EffectDevice
                            key={effect.id}
                            track={track}
                            effect={effect}
                            deviceRef={(element) => {
                                if (element) {
                                    deviceElements.current.set(
                                        effect.id,
                                        element
                                    );
                                } else {
                                    deviceElements.current.delete(effect.id);
                                }
                            }}
                            isDragged={drag?.itemId === effect.id}
                            onDragStart={(event) => startDrag(event, effect.id)}
                        />
                    ))}

                    {drag && (
                        <div
                            aria-hidden
                            className="pointer-events-none absolute inset-y-2 z-10 w-0.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]"
                            style={{ left: drag.indicatorOffset - 1 }}
                        />
                    )}

                    <EffectMenu
                        label={`Add effect to ${track.name}`}
                        className="flex w-28 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/12 text-[12px] font-medium text-faint-foreground transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary"
                        onSelect={(type) => addEffect(track.id, type)}
                    >
                        <Plus className="size-4" />
                        Add effect
                    </EffectMenu>
                </div>
            ) : (
                <div className="flex flex-1 items-center justify-center text-[12px] text-faint-foreground">
                    Select a track to see its effects
                </div>
            )}
        </div>
    );
};
