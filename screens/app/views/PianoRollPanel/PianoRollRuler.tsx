import { useDaw } from "@/hooks/useDaw";
import { getSecondsPerBar } from "@/lib/daw/timeline";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { PointerEvent } from "react";
import {
    getBarPixels,
    getBarStep,
    getRulerTicksStyle,
    MIN_LABEL_SPACING,
} from "../TracksPanel/grid";
import { PianoRollPlayhead } from "./PianoRollPlayhead";

interface PianoRollRulerProps {
    track: Track;
    pixelsPerSecond: number;
    /** Snaps a time to the grid, unless the event says otherwise. */
    snap: (seconds: number, event: PointerEvent) => number;
}

/**
 * Bar numbers, with the track's MIDI regions along the bottom in its colour,
 * as Logic's piano roll shows them, and selected ones outlined. Pressing it
 * moves the playhead.
 */
export const PianoRollRuler = ({
    track,
    pixelsPerSecond,
    snap,
}: PianoRollRulerProps) => {
    const { timelineBars, bpm, signature, seek, selectedRegionIds } = useDaw();
    const barPixels = getBarPixels(bpm, signature, pixelsPerSecond);
    const labelStep = getBarStep(barPixels, MIN_LABEL_SPACING);
    const secondsPerBar = getSecondsPerBar(bpm, signature);

    return (
        <div
            className="sticky top-0 z-20 h-6 shrink-0 cursor-pointer border-b bg-surface select-none"
            style={getRulerTicksStyle(bpm, signature, pixelsPerSecond)}
            onPointerDown={(event) => {
                if (event.button !== 0) {
                    return;
                }

                const { left } = event.currentTarget.getBoundingClientRect();

                seek(snap((event.clientX - left) / pixelsPerSecond, event));
            }}
        >
            {Array.from(
                { length: Math.ceil(timelineBars / labelStep) },
                (_, index) => index * labelStep
            ).map((bar) => (
                <span
                    key={bar}
                    className="absolute inset-y-0 flex items-start border-l border-white/14 pt-1 pl-1.5 font-mono text-[10px] leading-none text-muted-foreground"
                    style={{ left: bar * secondsPerBar * pixelsPerSecond }}
                >
                    {/* A number with no room before the timeline's end would
                        stick out past it, so only its line is drawn. */}
                    {(timelineBars - bar) * barPixels >= MIN_LABEL_SPACING &&
                        bar + 1}
                </span>
            ))}

            {track.regions.map((region) => (
                <span
                    key={region.id}
                    title={region.name}
                    className={cn(
                        "absolute bottom-0 h-1.5 rounded-t-xs bg-(--track)",
                        selectedRegionIds.includes(region.id)
                            ? "h-2 shadow-[inset_0_0_0_1px_white]"
                            : "opacity-80"
                    )}
                    style={{
                        left: region.startTime * pixelsPerSecond,
                        width: region.duration * pixelsPerSecond,
                    }}
                />
            ))}

            <PianoRollPlayhead pixelsPerSecond={pixelsPerSecond} />
        </div>
    );
};
