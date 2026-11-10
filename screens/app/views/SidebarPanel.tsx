import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { formatVolume } from "@/lib/daw/timeline";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";
import { CSSProperties, RefObject, useEffect, useRef } from "react";
import { LevelMeter } from "./LevelMeter";
import { useTrackDrag } from "./useTrackDrag";
import {
    MuteSoloButtons,
    PanKnob,
    TrackMenu,
    TrackName,
    VolumeSlider,
} from "./TrackControls";

/** Matches w-68. The timeline needs it to know how much of itself is hidden. */
export const SIDEBAR_WIDTH = 272;

/** The header's h-11.5 and each row's h-20. */
const HEADER_HEIGHT = 46;
const ROW_HEIGHT = 80;

interface SidebarPanelProps {
    /** The scroll container shared with the timeline. */
    scrollRef: RefObject<HTMLDivElement | null>;
}

/**
 * The track headers. They share one scroll container with the timeline and
 * stick to its left edge, so both move in the same frame when scrolled. Their
 * background is opaque, because the timeline scrolls underneath.
 */
export const SidebarPanel = ({ scrollRef }: SidebarPanelProps) => {
    const { tracks, selectedTrackId, addTrack, selectTrack } = useDaw();
    const firstRowRef = useRef<HTMLDivElement>(null);
    const { drag, startDrag } = useTrackDrag({
        axis: "y",
        itemSize: ROW_HEIGHT,
        getListStart: () =>
            firstRowRef.current?.getBoundingClientRect().top ?? 0,
        getScroller: () => scrollRef.current,
        // The sticky header covers the top of the shared scroller.
        coveredStart: HEADER_HEIGHT,
    });

    // Keeps a newly added track in view once the list overflows.
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [tracks.length, scrollRef]);

    return (
        <div className="sticky left-0 z-30 flex w-68 shrink-0 flex-col border-r border-black/50 bg-surface shadow-[1px_0_0_oklch(1_0_0/0.04)]">
            <div className="sticky top-0 z-10 flex h-11.5 shrink-0 items-center justify-between border-b bg-surface pr-1.5 pl-3 shadow-[0_1px_0_oklch(0_0_0/0.3)]">
                <span className="flex items-baseline gap-2">
                    <span className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                        Tracks
                    </span>
                    <span className="font-mono text-[10px] text-faint-foreground">
                        {tracks.length - 1}
                    </span>
                </span>
                <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Add track"
                    title="Add track"
                    onClick={addTrack}
                >
                    <Plus />
                </Button>
            </div>

            {tracks.map((track, index) => {
                const isSelected = track.id === selectedTrackId;

                return (
                    <div
                        key={track.id}
                        ref={index === 0 ? firstRowRef : undefined}
                        className={cn(
                            "group relative flex h-20 flex-col justify-center gap-3 border-b border-white/5 pr-2.5 pl-4 transition-[background-color,opacity] select-none",
                            isSelected
                                ? "bg-white/[0.055]"
                                : "hover:bg-white/[0.02]",
                            drag?.trackId === track.id && "opacity-45"
                        )}
                        style={{ "--track": track.color } as CSSProperties}
                        onPointerDown={(event) => {
                            selectTrack(track.id);
                            startDrag(event, track);
                        }}
                    >
                        <span
                            aria-hidden
                            className={cn(
                                "absolute inset-y-0 left-0 bg-(--track) transition-[width]",
                                isSelected ? "w-1" : "w-[3px] opacity-80"
                            )}
                        />

                        <div className="flex items-center gap-2">
                            <span className="w-3.5 shrink-0 font-mono text-[10px] text-faint-foreground">
                                {track.isMaster ? "" : index + 1}
                            </span>
                            <TrackName
                                track={track}
                                className={cn(
                                    "min-w-0 flex-1 truncate text-[13px] font-semibold",
                                    !isSelected && "text-foreground/85"
                                )}
                            />
                            <TrackMenu track={track} />
                            <MuteSoloButtons track={track} />
                        </div>

                        <div className="flex items-center gap-2 pl-5.5">
                            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                                <VolumeSlider track={track} />
                                <LevelMeter trackId={track.id} />
                            </div>
                            <span className="w-12 shrink-0 text-right font-mono text-[10px] text-muted-foreground">
                                {formatVolume(track.volume)}
                            </span>
                            <PanKnob track={track} className="size-[22px]" />
                        </div>
                    </div>
                );
            })}

            {drag && (
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 z-20 h-0.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]"
                    style={{
                        top: HEADER_HEIGHT + drag.targetIndex * ROW_HEIGHT - 1,
                    }}
                />
            )}
        </div>
    );
};
