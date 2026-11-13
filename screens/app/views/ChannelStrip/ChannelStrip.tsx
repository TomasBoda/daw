import { useDawActions } from "@/hooks/useDaw";
import { getTrackSelectMode } from "@/hooks/useTrackDrag";
import { formatPan, formatVolume } from "@/lib/daw/format";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { CSSProperties, memo, PointerEvent } from "react";
import { LevelMeter } from "../TrackControls/LevelMeter";
import { MuteSoloButtons } from "../TrackControls/MuteSoloButtons";
import { PanKnob } from "../TrackControls/PanKnob";
import { TrackName } from "../TrackControls/TrackName";
import { VolumeSlider } from "../TrackControls/VolumeSlider";
import { EffectSlots } from "./EffectSlots";
import { FaderScale } from "./FaderScale";
import { InstrumentSlot } from "./InstrumentSlot";
import { OutputSlot } from "./OutputSlot";

interface ChannelStripProps {
    track: Track;
    isSelected?: boolean;
    /**
     * Whether any track is an instrument track, as every strip then keeps an
     * instrument row, so their controls line up.
     */
    hasInstrumentRow?: boolean;
    /**
     * The name of the bus the track plays into, for its output slot. Only
     * the name, so a change to another track doesn't re-render the strip.
     */
    outputName?: string;
    /**
     * The effects panel shows the effects itself, and only ever holds the
     * selected track, so its strip has no slots and no selection highlight.
     */
    isInEffectsPanel?: boolean;
    /** Lets the mixer start a drag to reorder from this strip. */
    onDragStart?: (event: PointerEvent<HTMLDivElement>, track: Track) => void;
    isDragged?: boolean;
}

/**
 * Memoised, and its controls only read the DAW's actions, so a change to
 * another track, or to an effect, doesn't re-render every strip.
 */
export const ChannelStrip = memo(function ChannelStrip({
    track,
    isSelected = false,
    hasInstrumentRow = false,
    outputName = "",
    isInEffectsPanel = false,
    onDragStart,
    isDragged = false,
}: ChannelStripProps) {
    const { selectTrack } = useDawActions();

    return (
        <div
            className={cn(
                "relative flex w-24 shrink-0 flex-col items-center gap-2.5 border-r px-2 pt-3 pb-2.5 transition-opacity select-none",
                isSelected && "bg-white/5",
                isDragged && "opacity-45"
            )}
            style={{ "--track": track.color } as CSSProperties}
            onPointerDown={(event) => {
                // The effects panel's strip is always the main selected
                // track, so pressing it never changes the selection.
                selectTrack(
                    track.id,
                    isInEffectsPanel ? "keep" : getTrackSelectMode(event)
                );
                onDragStart?.(event, track);
            }}
        >
            {!isInEffectsPanel && (
                <div className="flex w-full flex-col gap-1">
                    {/* Every strip keeps the row, so their controls line up. */}
                    {hasInstrumentRow && <InstrumentSlot track={track} />}
                    <EffectSlots
                        track={track}
                        isBelowInstrument={hasInstrumentRow}
                    />
                    <OutputSlot track={track} outputName={outputName} />
                </div>
            )}

            <div className="flex h-7 items-center gap-1.5">
                <PanKnob track={track} className="size-7" />
                <span className="w-7 font-mono text-[10px] text-muted-foreground">
                    {!track.isMaster && formatPan(track.pan)}
                </span>
            </div>

            <span className="rounded-sm well px-1.5 py-0.75 font-mono text-[10px] leading-none text-foreground/85">
                {formatVolume(track.volume)}
            </span>

            <div className="flex min-h-0 flex-1 gap-1.5">
                <FaderScale />
                <VolumeSlider track={track} orientation="vertical" />
                {/* Inset like the cap's travel, so meter and scale agree. */}
                <div className="flex py-2">
                    <LevelMeter trackId={track.id} orientation="vertical" />
                </div>
            </div>

            <MuteSoloButtons track={track} />

            {/* The name plate carries the track colour, solid once selected. */}
            <div
                className={cn(
                    "flex h-5.5 w-full items-center justify-center rounded-sm px-1.5 transition-colors",
                    isSelected
                        ? "bg-(--track) text-black/85"
                        : "bg-[color-mix(in_oklch,var(--track)_20%,transparent)] ring-1 ring-[color-mix(in_oklch,var(--track)_32%,transparent)] ring-inset"
                )}
            >
                <TrackName
                    track={track}
                    className="min-w-0 truncate text-[11px] font-medium"
                />
            </div>
        </div>
    );
});
