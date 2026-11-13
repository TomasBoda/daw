import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDaw } from "@/hooks/useDaw";
import { useTrackDrag } from "@/hooks/useTrackDrag";
import { TRACK_HEIGHT } from "@/lib/constants";
import { AudioLines, Piano, Plus } from "lucide-react";
import { RefObject, useEffect, useRef } from "react";
import { SidebarTrack } from "./SidebarTrack";

/** The header's h-11.5. */
const HEADER_HEIGHT = 46;

/** Asks which kind of track to add, as Logic's New Tracks dialog does. */
const AddTrackMenu = () => {
    const { addTrack } = useDaw();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={
                    <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label="Add track"
                        title="Add track"
                    />
                }
            >
                <Plus />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => addTrack("audio")}>
                    <AudioLines />
                    Audio Track
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => addTrack("instrument")}>
                    <Piano />
                    Instrument Track
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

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
    const firstRowRef = useRef<HTMLDivElement>(null);

    const daw = useDaw();

    const { drag, startDrag } = useTrackDrag({
        axis: "y",
        itemSize: TRACK_HEIGHT,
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
    }, [daw.tracks.length, scrollRef]);

    return (
        <div className="sticky left-0 z-30 flex w-68 shrink-0 flex-col border-r border-black/50 bg-surface shadow-[1px_0_0_oklch(1_0_0/0.04)]">
            <div className="sticky top-0 z-10 flex h-11.5 shrink-0 items-center justify-between border-b bg-surface pr-1.5 pl-3 shadow-[0_1px_0_oklch(0_0_0/0.3)]">
                <span className="flex items-baseline gap-2">
                    <span className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                        Tracks
                    </span>

                    <span className="font-mono text-[10px] text-faint-foreground">
                        {daw.tracks.length - 1}
                    </span>
                </span>

                <AddTrackMenu />
            </div>

            {daw.tracks.map((track, index) => (
                <SidebarTrack
                    key={track.id}
                    track={track}
                    index={index}
                    isSelected={daw.selectedTrackIds.includes(track.id)}
                    isDragged={drag?.trackId === track.id}
                    startDrag={startDrag}
                    ref={index === 0 ? firstRowRef : undefined}
                />
            ))}

            {drag && (
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 z-20 h-0.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]"
                    style={{
                        top:
                            HEADER_HEIGHT + drag.targetIndex * TRACK_HEIGHT - 1,
                    }}
                />
            )}
        </div>
    );
};
