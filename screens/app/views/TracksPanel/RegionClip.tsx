import { useDaw } from "@/hooks/useDaw";
import { DRAG_THRESHOLD, TRACK_HEIGHT } from "@/lib/constants";
import {
    findNearestFreeStart,
    trimRegionEnd,
    trimRegionStart,
} from "@/lib/daw/regions";
import type { Region, RegionRange, Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { PointerEvent, useRef, useState } from "react";
import { RegionBlock } from "./RegionBlock";
import { usePixelsPerSecond } from "./ScaleContext";
import { TrimHandle, type TrimEdge } from "./TrimHandle";
import { useSnap } from "./useSnap";

/**
 * Drawn inside the region's edges, on a layer above its name bar and
 * waveform, so selecting never makes a region look bigger.
 */
const SELECTED_REGION_OUTLINE =
    "after:pointer-events-none after:absolute after:inset-0 after:rounded-[4px] after:ring-[1.5px] after:ring-white after:ring-inset";

interface RegionClipProps {
    track: Track;
    region: Region;
}

interface RegionDrag {
    trackId: string;
    startTime: number;
    isCopy: boolean;
}

interface RegionTrim {
    edge: TrimEdge;
    range: RegionRange;
}

/** A region on its lane: drag to move, Alt-drag to copy, edges to trim. */
export const RegionClip = ({ track, region }: RegionClipProps) => {
    const {
        tracks,
        timelineSeconds,
        selectedRegionId,
        moveRegion,
        copyRegion,
        trimRegion,
        selectRegion,
    } = useDaw();
    const snap = useSnap();
    const pixelsPerSecond = usePixelsPerSecond();
    const [drag, setDrag] = useState<RegionDrag | null>(null);
    const [trim, setTrim] = useState<RegionTrim | null>(null);
    const dragOrigin = useRef({ x: 0, y: 0 });
    const shownRegion = trim ? { ...region, ...trim.range } : region;
    const startTime = drag?.startTime ?? shownRegion.startTime;
    const trackIndex = tracks.indexOf(track);
    const dragTrack = tracks.find(({ id }) => id === drag?.trackId) ?? track;
    const laneOffset = (tracks.indexOf(dragTrack) - trackIndex) * TRACK_HEIGHT;
    const isCopying = drag?.isCopy === true;
    const hasLeftOrigin =
        drag !== null &&
        (drag.trackId !== track.id || drag.startTime !== region.startTime);

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        // Otherwise the lane underneath would clear the selection.
        event.stopPropagation();

        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        dragOrigin.current = { x: event.clientX, y: event.clientY };
        selectRegion(track.id, region.id);

        const edge = (event.target as HTMLElement).dataset.trimEdge as
            TrimEdge | undefined;

        if (edge && !event.altKey) {
            const { startTime, audioOffset, duration } = region;

            setTrim({ edge, range: { startTime, audioOffset, duration } });

            return;
        }

        setDrag({
            trackId: track.id,
            startTime: region.startTime,
            isCopy: event.altKey,
        });
    };

    const handleTrimMove = (
        event: PointerEvent<HTMLDivElement>,
        edge: TrimEdge
    ) => {
        const deltaSeconds =
            (event.clientX - dragOrigin.current.x) / pixelsPerSecond;
        const others = track.regions.filter(({ id }) => id !== region.id);
        const range =
            edge === "start"
                ? trimRegionStart(
                      region,
                      others,
                      snap(region.startTime + deltaSeconds, event)
                  )
                : trimRegionEnd(
                      region,
                      others,
                      snap(
                          region.startTime + region.duration + deltaSeconds,
                          event
                      )
                  );

        setTrim({ edge, range });
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (trim) {
            handleTrimMove(event, trim.edge);

            return;
        }

        if (!drag) {
            return;
        }

        const deltaX = event.clientX - dragOrigin.current.x;
        const deltaY = event.clientY - dragOrigin.current.y;

        // The original occupies its own spot, so even a tiny movement would
        // place the copy next to it. An Alt-click must not create anything.
        if (
            drag.isCopy &&
            !hasLeftOrigin &&
            Math.hypot(deltaX, deltaY) < DRAG_THRESHOLD
        ) {
            return;
        }

        const deltaSeconds = deltaX / pixelsPerSecond;
        const deltaLanes = Math.round(deltaY / TRACK_HEIGHT);
        // The master is always last and can't hold regions.
        const targetTrack =
            tracks[
                Math.min(
                    Math.max(trackIndex + deltaLanes, 0),
                    tracks.length - 2
                )
            ];
        const nearestStart = findNearestFreeStart(
            drag.isCopy
                ? targetTrack.regions
                : targetTrack.regions.filter(({ id }) => id !== region.id),
            snap(region.startTime + deltaSeconds, event),
            region.duration,
            timelineSeconds
        );

        if (nearestStart !== null) {
            setDrag({
                trackId: targetTrack.id,
                startTime: nearestStart,
                isCopy: drag.isCopy,
            });
        }
    };

    const handlePointerUp = () => {
        if (trim) {
            trimRegion(track.id, region.id, trim.range);
        } else if (drag && hasLeftOrigin) {
            if (drag.isCopy) {
                copyRegion(region, drag.trackId, drag.startTime);
            } else {
                moveRegion(region.id, drag.trackId, drag.startTime);
            }
        }

        setDrag(null);
        setTrim(null);
    };

    const handlePointerCancel = () => {
        setDrag(null);
        setTrim(null);
    };

    const getCursorClass = () => {
        if (trim) {
            return "cursor-ew-resize";
        }

        return isCopying ? "cursor-copy" : "cursor-grab active:cursor-grabbing";
    };

    return (
        <>
            <RegionBlock
                region={shownRegion}
                track={isCopying ? track : dragTrack}
                startTime={isCopying ? region.startTime : startTime}
                laneOffset={isCopying ? 0 : laneOffset}
                className={cn(
                    getCursorClass(),
                    region.id === selectedRegionId &&
                        cn("z-1", SELECTED_REGION_OUTLINE)
                )}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
            >
                <TrimHandle edge="start" />
                <TrimHandle edge="end" />
            </RegionBlock>

            {isCopying && hasLeftOrigin && (
                <RegionBlock
                    region={region}
                    track={dragTrack}
                    startTime={startTime}
                    laneOffset={laneOffset}
                    className={cn(
                        "pointer-events-none z-1 opacity-80",
                        SELECTED_REGION_OUTLINE
                    )}
                />
            )}
        </>
    );
};
