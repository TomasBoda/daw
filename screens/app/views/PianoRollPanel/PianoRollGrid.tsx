import { useDaw } from "@/hooks/useDaw";
import { PIANO_ROLL_ROW_HEIGHT } from "@/lib/constants";
import { HIGHEST_PITCH, isBlackKey } from "@/lib/daw/midi";
import type { PlacedNote } from "@/lib/daw/noteEdits";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { ComponentProps, CSSProperties, RefObject } from "react";
import { getGridStyle } from "../TracksPanel/grid";
import { NoteBlock } from "./NoteBlock";
import { PianoRollPlayhead } from "./PianoRollPlayhead";

/** Grid lines between beats thin out below this spacing. */
const MIN_DIVISION_SPACING = 6;

const ROWS = Array.from(
    { length: HIGHEST_PITCH + 1 },
    (_, index) => HIGHEST_PITCH - index
);

interface PianoRollGridProps extends ComponentProps<"div"> {
    ref: RefObject<HTMLDivElement | null>;
    track: Track;
    notes: PlacedNote[];
    selectedKeys: Set<string>;
    pixelsPerSecond: number;
    /** The snap grid's spacing, in seconds. */
    gridSeconds: number;
    marquee: CSSProperties | null;
}

/**
 * The notes over a row per pitch, with the track's regions lit and the space
 * outside them darker, as Logic draws them.
 */
export const PianoRollGrid = ({
    ref,
    track,
    notes,
    selectedKeys,
    pixelsPerSecond,
    gridSeconds,
    marquee,
    className,
    ...props
}: PianoRollGridProps) => {
    const { bpm, selectedRegionIds } = useDaw();
    const divisionPixels = gridSeconds * pixelsPerSecond;

    return (
        <div
            ref={ref}
            className={cn(
                "relative shrink-0 touch-none bg-black/25 select-none",
                className
            )}
            style={{ height: ROWS.length * PIANO_ROLL_ROW_HEIGHT }}
            {...props}
        >
            {track.regions.map((region) => (
                <div
                    key={region.id}
                    aria-hidden
                    className={cn(
                        "pointer-events-none absolute inset-y-0 border-x",
                        // Selected as on the timeline: outlined in white.
                        selectedRegionIds.includes(region.id)
                            ? "border-white/45 bg-[color-mix(in_oklch,var(--track)_7%,var(--background))]"
                            : "border-[color-mix(in_oklch,var(--track)_45%,transparent)] bg-background"
                    )}
                    style={{
                        left: region.startTime * pixelsPerSecond,
                        width: region.duration * pixelsPerSecond,
                    }}
                />
            ))}

            <div aria-hidden className="pointer-events-none absolute inset-0">
                {ROWS.map((pitch) => (
                    <div
                        key={pitch}
                        className={cn(
                            "border-b",
                            isBlackKey(pitch)
                                ? "border-white/3 bg-black/22"
                                : "border-white/4",
                            pitch % 12 === 0 && "border-white/10"
                        )}
                        style={{ height: PIANO_ROLL_ROW_HEIGHT }}
                    />
                ))}
            </div>

            <div
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={getGridStyle(bpm, pixelsPerSecond)}
            />

            {divisionPixels >= MIN_DIVISION_SPACING && (
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0"
                    style={{
                        backgroundImage:
                            "linear-gradient(to right, oklch(1 0 0 / 2%) 1px, transparent 1px)",
                        backgroundSize: `${divisionPixels}px 100%`,
                    }}
                />
            )}

            {notes.map((note) => (
                <NoteBlock
                    key={note.key}
                    note={note}
                    pixelsPerSecond={pixelsPerSecond}
                    isSelected={selectedKeys.has(note.key)}
                />
            ))}

            {marquee && (
                <div
                    aria-hidden
                    className="pointer-events-none absolute z-10 rounded-[2px] border border-primary/70 bg-primary/12"
                    style={marquee}
                />
            )}

            <PianoRollPlayhead pixelsPerSecond={pixelsPerSecond} />
        </div>
    );
};
