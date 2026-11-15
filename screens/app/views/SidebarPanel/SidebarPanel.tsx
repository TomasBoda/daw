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
import { AudioLines, Merge, Piano, Plus } from "lucide-react";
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
                <DropdownMenuItem onClick={() => addTrack("bus")}>
                    <Merge />
                    Bus Track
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

    // Another song starts at its top left, at bar 1 and its first track.
    useEffect(() => {
        scrollRef.current?.scrollTo({ top: 0, left: 0 });
    }, [daw.songKey, scrollRef]);

    const trackCount = useRef(daw.tracks.length);

    // A track that was just added, duplicated or imported is selected. The
    // view only moves if that track is out of sight, and then just far enough
    // to show it, so adding one never loses the user's place.
    useEffect(() => {
        const scroller = scrollRef.current;
        const hasGrown = daw.tracks.length > trackCount.current;

        trackCount.current = daw.tracks.length;

        if (!scroller || !hasGrown) {
            return;
        }

        const index = daw.tracks.findIndex(
            ({ id }) => id === daw.selectedTrackId
        );

        if (index === -1) {
            return;
        }

        // Within the rows, which show below the sticky header.
        const top = index * TRACK_HEIGHT;
        const viewHeight = scroller.clientHeight - HEADER_HEIGHT;

        if (top < scroller.scrollTop) {
            scroller.scrollTop = top;
        } else if (top + TRACK_HEIGHT > scroller.scrollTop + viewHeight) {
            scroller.scrollTop = top + TRACK_HEIGHT - viewHeight;
        }
    }, [daw.tracks, daw.selectedTrackId, scrollRef]);

    return (
        <div
            className="sticky left-0 z-30 flex w-68 shrink-0 flex-col border-r bg-surface"
            // Select All then takes the tracks.
            data-focus-area="tracks"
        >
            {/* Above the rows' fader caps (z-10), which scroll under it. */}
            <div className="sticky top-0 z-20 flex h-11.5 shrink-0 items-center justify-between border-b bg-surface pr-2 pl-4">
                <span className="flex items-baseline gap-2">
                    <span className="label-caps text-muted-foreground">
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
                    className="pointer-events-none absolute inset-x-0 z-20 h-0.5 drop-line"
                    style={{
                        top:
                            HEADER_HEIGHT + drag.targetIndex * TRACK_HEIGHT - 1,
                    }}
                />
            )}
        </div>
    );
};
