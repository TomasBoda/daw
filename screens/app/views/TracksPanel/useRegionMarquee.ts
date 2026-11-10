import { useDaw } from "@/hooks/useDaw";
import { DRAG_THRESHOLD, TRACK_HEIGHT } from "@/lib/constants";
import { PointerEvent, useRef, useState } from "react";

/** A rectangle in the lanes' own pixels. */
export interface MarqueeRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

/** A region block's inset-y-1, so a rectangle in the gap doesn't catch it. */
const REGION_INSET = 4;

interface MarqueePress {
    x: number;
    y: number;
    /** Regions that stay selected however the rectangle changes. */
    kept: string[];
    hasMoved: boolean;
    /** What was last selected, to only update the selection on a change. */
    selectedKey: string | null;
}

/** Where the pointer is in the lanes, which scroll with the shared scroller. */
const getLocalPoint = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();

    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
};

/**
 * Drag on empty lane space to draw a selection rectangle. Every region it
 * touches is selected as it grows or shrinks, and the selection stays once the
 * pointer is released. The selected tracks don't change. Cmd (Ctrl elsewhere) adds to the regions already
 * selected. A click without a drag selects that lane's track, as before.
 * Regions stop their own presses, so this only starts on empty space.
 */
export const useRegionMarquee = (pixelsPerSecond: number) => {
    const { tracks, selectedRegionIds, selectRegion, selectRegions } = useDaw();
    const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
    const press = useRef<MarqueePress | null>(null);

    const getLaneTrack = (y: number) =>
        tracks[
            Math.min(
                Math.max(Math.floor(y / TRACK_HEIGHT), 0),
                tracks.length - 1
            )
        ];

    const getTouchedRegionIds = (rect: MarqueeRect) =>
        tracks.flatMap((track, index) => {
            const top = index * TRACK_HEIGHT + REGION_INSET;
            const bottom = (index + 1) * TRACK_HEIGHT - REGION_INSET;

            if (bottom <= rect.top || top >= rect.top + rect.height) {
                return [];
            }

            return track.regions
                .filter(({ startTime, duration }) => {
                    const left = startTime * pixelsPerSecond;
                    const right = (startTime + duration) * pixelsPerSecond;

                    return right > rect.left && left < rect.left + rect.width;
                })
                .map(({ id }) => id);
        });

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        const { x, y } = getLocalPoint(event);

        event.currentTarget.setPointerCapture(event.pointerId);
        press.current = {
            x,
            y,
            kept: event.metaKey || event.ctrlKey ? selectedRegionIds : [],
            hasMoved: false,
            selectedKey: null,
        };
    };

    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const pressed = press.current;

        if (!pressed) {
            return;
        }

        const { x, y } = getLocalPoint(event);

        if (
            !pressed.hasMoved &&
            Math.hypot(x - pressed.x, y - pressed.y) < DRAG_THRESHOLD
        ) {
            return;
        }

        pressed.hasMoved = true;

        const rect = {
            left: Math.min(x, pressed.x),
            top: Math.min(y, pressed.y),
            width: Math.abs(x - pressed.x),
            height: Math.abs(y - pressed.y),
        };
        const regionIds = [
            ...new Set([...pressed.kept, ...getTouchedRegionIds(rect)]),
        ];
        const selectedKey = regionIds.join();

        setMarquee(rect);

        if (selectedKey === pressed.selectedKey) {
            return;
        }

        pressed.selectedKey = selectedKey;
        selectRegions(regionIds);
    };

    const onPointerUp = () => {
        const pressed = press.current;

        if (pressed && !pressed.hasMoved) {
            selectRegion(getLaneTrack(pressed.y).id, null);
        }

        press.current = null;
        setMarquee(null);
    };

    const onPointerCancel = () => {
        press.current = null;
        setMarquee(null);
    };

    return {
        marquee,
        handlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel,
        },
    };
};
