import { useDaw } from "@/hooks/useDaw";
import { DRAG_THRESHOLD, TRACK_HEIGHT } from "@/lib/constants";
import {
    findNearestFreeStart,
    isRangeFree,
    stretchRegionEdge,
    trimRegionEnd,
    trimRegionStart,
} from "@/lib/daw/regions";
import {
    canHoldRegions,
    type AudioRegion,
    type Region,
    type RegionRange,
    type StretchRange,
    type Track,
} from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { PointerEvent, useRef } from "react";
import { RegionBlock } from "./RegionBlock";
import { useRegionGesture } from "./RegionGesture";
import { usePixelsPerSecond } from "./ScaleContext";
import { TrimHandle, type TrimEdge } from "./TrimHandle";
import { useSnap } from "./useSnap";

/**
 * Drawn inside the region's edges, on a layer above its name bar and
 * waveform, so selecting never makes a region look bigger.
 */
const SELECTED_REGION_OUTLINE =
    "after:pointer-events-none after:absolute after:inset-0 after:rounded-[3px] after:ring-[1.5px] after:ring-white after:ring-inset";

interface RegionClipProps {
    track: Track;
    region: Region;
}

interface PlacedRegion {
    region: Region;
    track: Track;
    trackIndex: number;
}

interface Press {
    x: number;
    y: number;
    /**
     * A plain press on a region already among several selected keeps them all
     * for a drag. Released without moving, it selects just this region.
     */
    selectsAloneOnClick: boolean;
}

const getRange = ({ startTime, offset, duration }: Region) => ({
    startTime,
    offset,
    duration,
});

const getStretchRange = (region: AudioRegion): StretchRange => ({
    ...getRange(region),
    audioDuration: region.audioDuration,
    stretch: region.stretch,
});

/**
 * A region on its lane: drag to move, Alt-drag to copy, edges to trim, Alt on
 * an edge to stretch audio, Cmd+click to add it to the selection or take it
 * out, and double-click a MIDI region to open the piano roll. Selected
 * regions move, copy, trim and stretch together.
 */
export const RegionClip = ({ track, region }: RegionClipProps) => {
    const {
        tracks,
        timelineSeconds,
        selectedRegionIds,
        moveRegions,
        copyRegions,
        trimRegions,
        stretchRegions,
        selectRegion,
        openPianoRoll,
    } = useDaw();
    const { gesture, setGesture } = useRegionGesture();
    const snap = useSnap();
    const pixelsPerSecond = usePixelsPerSecond();
    // Only set on the clip that was pressed, which drives the gesture.
    const press = useRef<Press | null>(null);

    const ownGesture = gesture?.regionIds.includes(region.id) ? gesture : null;
    const move = ownGesture?.kind === "move" ? ownGesture : null;
    const resize =
        ownGesture?.kind === "trim" || ownGesture?.kind === "stretch"
            ? ownGesture
            : null;
    const shownRegion = resize
        ? ({ ...region, ...resize.ranges.get(region.id) } as Region)
        : region;
    const trackIndex = tracks.indexOf(track);
    const dragTrack = move
        ? (tracks[trackIndex + move.deltaLanes] ?? track)
        : track;
    // From the trimmed range, so a start trim moves the region as it's dragged.
    const startTime = shownRegion.startTime + (move?.deltaSeconds ?? 0);
    const laneOffset = (move?.deltaLanes ?? 0) * TRACK_HEIGHT;
    const isCopying = move?.isCopy === true;
    const hasLeftOrigin =
        move !== null && (move.deltaSeconds !== 0 || move.deltaLanes !== 0);

    /** The regions with these IDs that still exist, and where each one is. */
    const locate = (regionIds: string[]): PlacedRegion[] =>
        regionIds.flatMap((id) => {
            for (const [index, each] of tracks.entries()) {
                const found = each.regions.find((other) => other.id === id);

                if (found) {
                    return [{ region: found, track: each, trackIndex: index }];
                }
            }

            return [];
        });

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        // Otherwise the lane underneath would clear the selection.
        event.stopPropagation();

        if (event.button !== 0) {
            return;
        }

        const isSelected = selectedRegionIds.includes(region.id);
        let regionIds: string[];

        if (event.metaKey || event.ctrlKey) {
            selectRegion(track.id, region.id, "toggle");

            // Taken out of the selection, so there's nothing to drag.
            if (isSelected) {
                return;
            }

            regionIds = [...selectedRegionIds, region.id];
        } else if (isSelected && selectedRegionIds.length > 1) {
            regionIds = selectedRegionIds;
        } else {
            selectRegion(track.id, region.id);
            regionIds = [region.id];
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        press.current = {
            x: event.clientX,
            y: event.clientY,
            selectsAloneOnClick:
                !event.metaKey && !event.ctrlKey && regionIds.length > 1,
        };

        const edge = (event.target as HTMLElement).dataset.trimEdge as
            TrimEdge | undefined;

        const placed = locate(regionIds);
        const audioRegions = placed.flatMap(({ region: each }) =>
            each.kind === "audio" ? [each] : []
        );

        // Only audio stretches. With MIDI among them, Option trims as usual.
        if (edge && event.altKey && audioRegions.length === placed.length) {
            setGesture({
                kind: "stretch",
                regionIds,
                edge,
                ranges: new Map(
                    audioRegions.map((each) => [each.id, getStretchRange(each)])
                ),
            });

            return;
        }

        if (edge) {
            setGesture({
                kind: "trim",
                regionIds,
                edge,
                ranges: new Map(
                    locate(regionIds).map((placed) => [
                        placed.region.id,
                        getRange(placed.region),
                    ])
                ),
            });

            return;
        }

        setGesture({
            kind: "move",
            regionIds,
            deltaSeconds: 0,
            deltaLanes: 0,
            isCopy: event.altKey,
        });
    };

    /** How far the pressed region's edge has moved, once snapped. */
    const getEdgeShift = (
        event: PointerEvent<HTMLDivElement>,
        edge: TrimEdge,
        deltaSeconds: number
    ) => {
        const pressedEdge =
            edge === "start"
                ? region.startTime
                : region.startTime + region.duration;

        return snap(pressedEdge + deltaSeconds, event) - pressedEdge;
    };

    /**
     * Moves the same edge of every region by the same time: the pressed
     * region's edge snaps, and the others follow it by that amount. Each still
     * stops at its own audio's bounds, the minimum length and its neighbours.
     */
    const getTrimmedRanges = (
        event: PointerEvent<HTMLDivElement>,
        regionIds: string[],
        edge: TrimEdge,
        deltaSeconds: number
    ) => {
        const shift = getEdgeShift(event, edge, deltaSeconds);

        return new Map<string, RegionRange>(
            locate(regionIds).map(({ region: each, track: owner }) => {
                const others = owner.regions.filter(({ id }) => id !== each.id);

                return [
                    each.id,
                    edge === "start"
                        ? trimRegionStart(each, others, each.startTime + shift)
                        : trimRegionEnd(
                              each,
                              others,
                              each.startTime + each.duration + shift
                          ),
                ];
            })
        );
    };

    /**
     * Stretches the same edge of every region by the same time, as trimming
     * does. Each stops at the stretch limits and its neighbours.
     */
    const getStretchedRanges = (
        event: PointerEvent<HTMLDivElement>,
        regionIds: string[],
        edge: TrimEdge,
        deltaSeconds: number
    ) => {
        const shift = getEdgeShift(event, edge, deltaSeconds);

        return new Map<string, StretchRange>(
            locate(regionIds)
                .flatMap(({ region: each, track: owner }) =>
                    each.kind === "audio"
                        ? [{ region: each, track: owner }]
                        : []
                )
                .map(({ region: each, track: owner }) => [
                    each.id,
                    stretchRegionEdge(
                        each,
                        owner.regions.filter(({ id }) => id !== each.id),
                        edge,
                        edge === "start"
                            ? each.startTime + shift
                            : each.startTime + each.duration + shift
                    ),
                ])
        );
    };

    /**
     * A lone region lands in the nearest free spot, as before. A group moves
     * by the dragged region's snapped offset, but only while every region
     * fits, and otherwise stays where it last fitted.
     */
    const getMove = (
        event: PointerEvent<HTMLDivElement>,
        placed: PlacedRegion[],
        isCopy: boolean,
        deltaX: number,
        deltaY: number
    ) => {
        const wantedLanes = Math.round(deltaY / TRACK_HEIGHT);
        const wantedStart = snap(
            region.startTime + deltaX / pixelsPerSecond,
            event
        );
        // The master is always last and can't hold regions.
        const lastLane = tracks.length - 2;

        if (placed.length === 1) {
            const targetIndex = Math.min(
                Math.max(trackIndex + wantedLanes, 0),
                lastLane
            );
            const targetTrack = tracks[targetIndex];

            // Regions keep to their own kind of track.
            if (!canHoldRegions(targetTrack, tracks[trackIndex].kind)) {
                return null;
            }

            const nearestStart = findNearestFreeStart(
                isCopy
                    ? targetTrack.regions
                    : targetTrack.regions.filter(({ id }) => id !== region.id),
                wantedStart,
                region.duration,
                timelineSeconds
            );

            return nearestStart === null
                ? null
                : {
                      deltaSeconds: nearestStart - region.startTime,
                      deltaLanes: targetIndex - trackIndex,
                  };
        }

        const indexes = placed.map(({ trackIndex: index }) => index);
        const deltaLanes = Math.min(
            Math.max(wantedLanes, -Math.min(...indexes)),
            lastLane - Math.max(...indexes)
        );
        const earliest = Math.min(
            ...placed.map(({ region: each }) => each.startTime)
        );
        const latestEnd = Math.max(
            ...placed.map(({ region: each }) => each.startTime + each.duration)
        );
        const deltaSeconds = Math.min(
            Math.max(wantedStart - region.startTime, -earliest),
            timelineSeconds - latestEnd
        );
        const moving = new Set(placed.map(({ region: each }) => each.id));
        const fits = placed.every(
            ({ region: each, trackIndex: index }) =>
                canHoldRegions(
                    tracks[index + deltaLanes],
                    tracks[index].kind
                ) &&
                isRangeFree(
                    tracks[index + deltaLanes].regions.filter(
                        ({ id }) => isCopy || !moving.has(id)
                    ),
                    each.startTime + deltaSeconds,
                    each.duration
                )
        );

        return fits ? { deltaSeconds, deltaLanes } : null;
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const pressed = press.current;

        if (!pressed || !gesture) {
            return;
        }

        const deltaX = event.clientX - pressed.x;
        const deltaY = event.clientY - pressed.y;

        if (gesture.kind === "trim") {
            setGesture({
                ...gesture,
                ranges: getTrimmedRanges(
                    event,
                    gesture.regionIds,
                    gesture.edge,
                    deltaX / pixelsPerSecond
                ),
            });

            return;
        }

        if (gesture.kind === "stretch") {
            setGesture({
                ...gesture,
                ranges: getStretchedRanges(
                    event,
                    gesture.regionIds,
                    gesture.edge,
                    deltaX / pixelsPerSecond
                ),
            });

            return;
        }

        const hasMoved = gesture.deltaSeconds !== 0 || gesture.deltaLanes !== 0;

        // The original occupies its own spot, so even a tiny movement would
        // place the copy next to it. An Alt-click must not create anything.
        if (
            gesture.isCopy &&
            !hasMoved &&
            Math.hypot(deltaX, deltaY) < DRAG_THRESHOLD
        ) {
            return;
        }

        const next = getMove(
            event,
            locate(gesture.regionIds),
            gesture.isCopy,
            deltaX,
            deltaY
        );

        if (next) {
            setGesture({ ...gesture, ...next });
        }
    };

    const handlePointerUp = async () => {
        const pressed = press.current;

        press.current = null;

        if (!pressed || !gesture) {
            setGesture(null);

            return;
        }

        if (gesture.kind === "stretch") {
            const hasChanged = locate(gesture.regionIds).some(
                ({ region: each }) =>
                    each.kind === "audio" &&
                    gesture.ranges.get(each.id)?.stretch !== each.stretch
            );

            if (hasChanged) {
                // Keeps showing the new size while the audio renders, rather
                // than springing back until it's ready.
                await stretchRegions(gesture.ranges);
            }

            // Unless another drag has started meanwhile.
            setGesture((current) => (current === gesture ? null : current));

            return;
        }

        if (gesture.kind === "trim") {
            const hasChanged = locate(gesture.regionIds).some(
                ({ region: each }) => {
                    const range = gesture.ranges.get(each.id);

                    return (
                        range &&
                        (range.startTime !== each.startTime ||
                            range.duration !== each.duration)
                    );
                }
            );

            if (hasChanged) {
                trimRegions(gesture.ranges);
            }
        } else if (gesture.deltaSeconds !== 0 || gesture.deltaLanes !== 0) {
            const commit = gesture.isCopy ? copyRegions : moveRegions;

            commit(gesture.regionIds, gesture.deltaSeconds, gesture.deltaLanes);
        } else if (pressed.selectsAloneOnClick) {
            selectRegion(track.id, region.id);
        }

        setGesture(null);
    };

    const handlePointerCancel = () => {
        press.current = null;
        setGesture(null);
    };

    const getCursorClass = () => {
        if (resize) {
            return resize.kind === "stretch"
                ? "cursor-col-resize"
                : "cursor-ew-resize";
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
                    selectedRegionIds.includes(region.id) &&
                        cn("z-1", SELECTED_REGION_OUTLINE)
                )}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
                onDoubleClick={(event) => {
                    // Otherwise the lane would add a region underneath.
                    event.stopPropagation();

                    if (region.kind === "midi") {
                        openPianoRoll(track.id, region.id);
                    }
                }}
            >
                <TrimHandle edge="start" canStretch={region.kind === "audio"} />
                <TrimHandle edge="end" canStretch={region.kind === "audio"} />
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
