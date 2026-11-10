import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { formatVolume } from "@/lib/daw/timeline";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";
import { RefObject, useEffect } from "react";
import { LevelMeter } from "./LevelMeter";
import {
    ImportAudioButton,
    MuteSoloButtons,
    PanKnob,
    TrackName,
    VolumeSlider,
} from "./TrackControls";

/** Matches w-60. The timeline needs it to know how much of itself is hidden. */
export const SIDEBAR_WIDTH = 240;

/**
 * `bg-muted/50` laid over the background. It has to be opaque, because the
 * timeline scrolls underneath the sidebar.
 */
const OPAQUE_MUTED_BACKGROUND =
    "bg-[color-mix(in_oklab,var(--muted)_50%,var(--background))]";

interface SidebarPanelProps {
    /** The scroll container shared with the timeline. */
    scrollRef: RefObject<HTMLDivElement | null>;
}

/**
 * The track headers. They share one scroll container with the timeline and
 * stick to its left edge, so both move in the same frame when scrolled.
 */
export const SidebarPanel = ({ scrollRef }: SidebarPanelProps) => {
    const { tracks, selectedTrackId, addTrack, selectTrack } = useDaw();

    // Keeps a newly added track in view once the list overflows.
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [tracks.length, scrollRef]);

    return (
        <div
            className={cn(
                "sticky left-0 z-30 flex w-60 shrink-0 flex-col border-r",
                OPAQUE_MUTED_BACKGROUND
            )}
        >
            <div
                className={cn(
                    "sticky top-0 z-10 flex h-11.5 shrink-0 items-center justify-between border-b pr-1.5 pl-3 text-xs font-medium text-muted-foreground",
                    OPAQUE_MUTED_BACKGROUND
                )}
            >
                Tracks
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

            {tracks.map((track) => (
                <div
                    key={track.id}
                    className={cn(
                        "flex h-20 flex-col justify-center gap-2.5 border-b px-3",
                        track.id === selectedTrackId && "bg-primary/10"
                    )}
                    onPointerDown={() => selectTrack(track.id)}
                >
                    <div className="flex items-center gap-2">
                        <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: track.color }}
                        />
                        <TrackName
                            track={track}
                            className="min-w-0 flex-1 truncate text-sm font-medium"
                        />
                        <ImportAudioButton track={track} />
                        <MuteSoloButtons track={track} />
                    </div>

                    <div className="flex items-center gap-2">
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <VolumeSlider track={track} />
                            <LevelMeter trackId={track.id} />
                        </div>
                        <span className="w-14 shrink-0 text-right font-mono text-[10px] text-muted-foreground tabular-nums">
                            {formatVolume(track.volume)}
                        </span>
                        <PanKnob track={track} className="size-6" />
                    </div>
                </div>
            ))}
        </div>
    );
};
