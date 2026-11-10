import { useDaw } from "@/hooks/useDaw";
import {
    formatPan,
    formatVolume,
    MAX_VOLUME_DB,
    MIN_VOLUME_DB,
} from "@/lib/daw/timeline";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { CSSProperties, PointerEvent, useRef } from "react";
import { EffectSlots } from "./EffectSlots";
import { LevelMeter } from "./LevelMeter";
import { useTrackDrag } from "./useTrackDrag";
import {
    MuteSoloButtons,
    PanKnob,
    TrackName,
    VolumeSlider,
} from "./TrackControls";

/** Evenly spaced on the fader's linear dB travel, so they never crowd. */
const SCALE_MARKS = [0, -12, -24, -36, -48, -60];
/** Half the fader cap's h-4: its centre stops this far from either end. */
const FADER_CAP_HALF = 8;

/**
 * Where a level sits along the fader's travel, so the marks line up with the
 * centre of the cap rather than the ends of the track.
 */
const getScaleTop = (db: number) => {
    const position = (db - MIN_VOLUME_DB) / (MAX_VOLUME_DB - MIN_VOLUME_DB);

    return `calc(${FADER_CAP_HALF}px + ${1 - position} * (100% - ${FADER_CAP_HALF * 2}px))`;
};

const FaderScale = () => (
    <div
        aria-hidden
        className="relative w-4 font-mono text-[8px] leading-none text-faint-foreground"
    >
        {SCALE_MARKS.map((db) => (
            <span
                key={db}
                className="absolute right-0 -translate-y-1/2"
                style={{ top: getScaleTop(db) }}
            >
                {db === MIN_VOLUME_DB ? "∞" : Math.abs(db)}
            </span>
        ))}
    </div>
);

interface ChannelStripProps {
    track: Track;
    /**
     * The effects panel shows the effects itself, and only ever holds the
     * selected track, so its strip has no slots and no selection highlight.
     */
    isInEffectsPanel?: boolean;
    /** Lets the mixer start a drag to reorder from this strip. */
    onDragStart?: (event: PointerEvent<HTMLDivElement>) => void;
    isDragged?: boolean;
}

export const ChannelStrip = ({
    track,
    isInEffectsPanel = false,
    onDragStart,
    isDragged = false,
}: ChannelStripProps) => {
    const { selectedTrackId, selectTrack } = useDaw();
    const isSelected = !isInEffectsPanel && track.id === selectedTrackId;

    return (
        <div
            className={cn(
                "relative flex w-24 shrink-0 flex-col items-center gap-2.5 border-r border-black/40 px-2 pt-3 pb-2.5 shadow-[1px_0_0_oklch(1_0_0/0.03)] transition-opacity select-none",
                isSelected && "bg-white/[0.045]",
                isDragged && "opacity-45"
            )}
            style={{ "--track": track.color } as CSSProperties}
            onPointerDown={(event) => {
                selectTrack(track.id);
                onDragStart?.(event);
            }}
        >
            {isSelected && (
                <span
                    aria-hidden
                    className="absolute inset-x-0 top-0 h-0.5 bg-primary shadow-[0_0_8px_var(--primary)]"
                />
            )}

            {!isInEffectsPanel && <EffectSlots track={track} />}

            <div className="flex h-7 items-center gap-1.5">
                <PanKnob track={track} className="size-7" />
                <span className="w-7 font-mono text-[10px] text-muted-foreground">
                    {!track.isMaster && formatPan(track.pan)}
                </span>
            </div>

            <span className="rounded-[4px] bg-display px-1.5 py-0.5 font-mono text-[10px] text-foreground/85 ring-1 ring-white/6">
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

            <div className="flex w-full items-center justify-center rounded-[4px] bg-[color-mix(in_oklch,var(--track)_26%,transparent)] px-1.5 py-1 ring-1 ring-[color-mix(in_oklch,var(--track)_40%,transparent)]">
                <TrackName
                    track={track}
                    className="min-w-0 truncate text-[11px] font-semibold"
                />
            </div>
        </div>
    );
};

/** Each strip's w-24, which is also the gap between their left edges. */
const STRIP_WIDTH = 96;

export const BottomPanel = () => {
    const { tracks } = useDaw();
    const scrollerRef = useRef<HTMLDivElement>(null);
    const firstStripRef = useRef<HTMLDivElement>(null);
    const { drag, startDrag } = useTrackDrag({
        axis: "x",
        itemSize: STRIP_WIDTH,
        getListStart: () =>
            firstStripRef.current?.getBoundingClientRect().left ?? 0,
        getScroller: () => scrollerRef.current,
        // The master strip sticks over the right end.
        coveredEnd: STRIP_WIDTH,
    });

    return (
        <div
            ref={scrollerRef}
            className="relative flex h-[26rem] min-h-72 w-full overflow-x-auto border-t border-black/50 bg-surface shadow-[inset_0_1px_0_oklch(1_0_0/0.04)]"
        >
            {tracks.map((track, index) =>
                track.isMaster ? (
                    <div
                        key={track.id}
                        className="sticky right-0 z-10 ml-auto flex border-l border-black/50 bg-surface"
                    >
                        <ChannelStrip track={track} />
                    </div>
                ) : (
                    <div
                        key={track.id}
                        ref={index === 0 ? firstStripRef : undefined}
                        className="flex shrink-0"
                    >
                        <ChannelStrip
                            track={track}
                            isDragged={drag?.trackId === track.id}
                            onDragStart={(event) => startDrag(event, track)}
                        />
                    </div>
                )
            )}

            {drag && (
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 z-20 w-0.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]"
                    style={{ left: drag.targetIndex * STRIP_WIDTH - 1 }}
                />
            )}
        </div>
    );
};
