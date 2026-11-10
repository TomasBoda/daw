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
    TrackName,
    VolumeSlider,
} from "./TrackControls";

interface SidebarPanelProps {
    scrollRef: RefObject<HTMLDivElement | null>;
    onScroll: () => void;
}

export const SidebarPanel = ({ scrollRef, onScroll }: SidebarPanelProps) => {
    const { tracks, selectedTrackId, addTrack, selectTrack } = useDaw();

    // Keeps a newly added track in view once the list overflows.
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [tracks.length, scrollRef]);

    return (
        <div className="flex h-full w-60 shrink-0 flex-col border-r bg-muted/50">
            <div className="flex h-11.5 shrink-0 items-center justify-between border-b pr-1.5 pl-3 text-xs font-medium text-muted-foreground">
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

            <div
                ref={scrollRef}
                onScroll={onScroll}
                className="min-h-0 flex-1 scrollbar-none overflow-y-auto"
            >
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
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};
