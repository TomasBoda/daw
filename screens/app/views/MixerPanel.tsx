import { useDaw } from "@/hooks/useDaw";
import { useTrackDrag } from "@/hooks/useTrackDrag";
import { BOTTOM_PANEL_HEIGHT } from "@/lib/constants";
import { useRef } from "react";
import { ChannelStrip } from "./ChannelStrip/ChannelStrip";

/** Each strip's w-24, which is also the gap between their left edges. */
const STRIP_WIDTH = 96;

/** The mixer: a channel strip per track, with the master stuck on the right. */
export const MixerPanel = () => {
    const { tracks, selectedTrackIds } = useDaw();
    const hasInstrumentRow = tracks.some(({ kind }) => kind === "instrument");
    const trackNames = new Map(tracks.map(({ id, name }) => [id, name]));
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
            className="relative flex min-h-72 w-full overflow-x-auto border-t bg-surface"
            // Select All then takes the tracks.
            data-focus-area="tracks"
            style={{ height: BOTTOM_PANEL_HEIGHT }}
        >
            {tracks.map((track, index) =>
                track.isMaster ? (
                    <div
                        key={track.id}
                        className="sticky right-0 z-10 ml-auto flex border-l bg-surface"
                    >
                        <ChannelStrip
                            track={track}
                            isSelected={selectedTrackIds.includes(track.id)}
                            hasInstrumentRow={hasInstrumentRow}
                            outputName={trackNames.get(track.outputId ?? "")}
                        />
                    </div>
                ) : (
                    <div
                        key={track.id}
                        ref={index === 0 ? firstStripRef : undefined}
                        className="flex shrink-0"
                    >
                        <ChannelStrip
                            track={track}
                            isSelected={selectedTrackIds.includes(track.id)}
                            hasInstrumentRow={hasInstrumentRow}
                            outputName={trackNames.get(track.outputId ?? "")}
                            isDragged={drag?.trackId === track.id}
                            onDragStart={startDrag}
                        />
                    </div>
                )
            )}

            {drag && (
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 z-20 w-0.5 drop-line"
                    style={{ left: drag.targetIndex * STRIP_WIDTH - 1 }}
                />
            )}
        </div>
    );
};
