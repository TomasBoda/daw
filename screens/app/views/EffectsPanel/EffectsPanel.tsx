import { useDaw } from "@/hooks/useDaw";
import { useReorderDrag } from "@/hooks/useReorderDrag";
import { BOTTOM_PANEL_HEIGHT } from "@/lib/constants";
import { Plus } from "lucide-react";
import { useRef } from "react";
import { ChannelStrip } from "../ChannelStrip/ChannelStrip";
import { EffectMenu } from "../EffectView/EffectMenu";
import { EffectDevice } from "./EffectDevice";
import { InstrumentDevice } from "./InstrumentDevice";

/** The list's gap-2, which the drop line sits in the middle of. */
const DEVICE_GAP = 8;

/**
 * The selected track's channel strip, as the mixer shows it, then its
 * instrument, if it has one, and every effect side by side, in chain order.
 */
export const EffectsPanel = () => {
    const { tracks, selectedTrackId, addEffect, moveEffect } = useDaw();
    const track = tracks.find(({ id }) => id === selectedTrackId);
    const outputName = tracks.find(({ id }) => id === track?.outputId)?.name;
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
            // Shrinks like the mixer in a short window, scrolling its effects,
            // before the track lanes get too small.
            className="flex min-h-72 w-full border-t bg-surface"
            style={{ height: BOTTOM_PANEL_HEIGHT }}
        >
            {track ? (
                <ChannelStrip
                    track={track}
                    isSelected
                    // As in the mixer, where every strip keeps the row
                    // while any track plays an instrument.
                    hasInstrumentRow={tracks.some(
                        ({ kind }) => kind === "instrument"
                    )}
                    outputName={outputName}
                    isInEffectsPanel
                />
            ) : (
                // Keeps the strip's place, so the panel doesn't jump on select.
                <div className="w-24 shrink-0 border-r" />
            )}

            {track ? (
                <div
                    ref={listRef}
                    className="relative flex min-w-0 flex-1 gap-2 overflow-auto p-2"
                >
                    {track.instrument && <InstrumentDevice track={track} />}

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
                            className="pointer-events-none absolute inset-y-2 z-10 w-0.5 drop-line"
                            style={{ left: drag.indicatorOffset - 1 }}
                        />
                    )}

                    <EffectMenu
                        label={`Add effect to ${track.name}`}
                        className="flex w-28 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/12 text-[12px] font-medium text-faint-foreground transition-colors hover:border-white/25 hover:bg-white/4 hover:text-foreground"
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
