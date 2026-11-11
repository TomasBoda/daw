import { SegmentedControl } from "@/components/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { formatCount, formatNoteLength } from "@/lib/daw/format";
import { getInstrumentDefinition } from "@/lib/daw/instruments/registry";
import type { PlacedNote } from "@/lib/daw/noteEdits";
import type { Track } from "@/lib/daw/tracks";
import { Magnet, Trash2 } from "lucide-react";

/** Snap grids, in beats: quarter notes down to 32nd notes. */
export const GRID_DIVISIONS = [1, 0.5, 0.25, 0.125];

const GRID_OPTIONS = GRID_DIVISIONS.map((beats) => ({
    value: beats,
    label: formatNoteLength(beats),
}));

const SECTION_LABEL_CLASS =
    "text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase";

interface PianoRollToolbarProps {
    track: Track;
    notes: PlacedNote[];
    selected: PlacedNote[];
    division: number;
    onDivisionChange: (beats: number) => void;
    /** Sets every selected note's velocity, from 1 to 127. */
    onVelocityChange: (velocity: number) => void;
    onQuantize: () => void;
    onDelete: () => void;
}

/**
 * The piano roll's controls: the track, the snap grid, and what applies to the
 * selected notes.
 */
export const PianoRollToolbar = ({
    track,
    notes,
    selected,
    division,
    onDivisionChange,
    onVelocityChange,
    onQuantize,
    onDelete,
}: PianoRollToolbarProps) => {
    const velocity = selected.length
        ? Math.round(
              (selected.reduce((sum, { note }) => sum + note.velocity, 0) /
                  selected.length) *
                  127
          )
        : null;
    const instrument = track.instrument
        ? getInstrumentDefinition(track.instrument.type).name
        : "";

    return (
        <div className="flex h-10 shrink-0 items-center gap-4 border-b border-black/40 px-3 shadow-[0_1px_0_oklch(1_0_0/0.03)]">
            <div className="flex min-w-0 items-center gap-2">
                <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full bg-(--track)"
                />
                <span className="truncate text-[12px] font-semibold">
                    {track.name}
                </span>
                <span className="truncate text-[11px] text-faint-foreground">
                    {instrument}
                </span>
            </div>

            <div className="flex items-center gap-2">
                <span className={SECTION_LABEL_CLASS}>Snap</span>
                <SegmentedControl
                    label="Snap grid"
                    value={division}
                    options={GRID_OPTIONS}
                    onChange={onDivisionChange}
                    className="[&_button]:h-6 [&_button]:font-mono [&_button]:text-[11px]"
                />
            </div>

            <div
                className="flex items-center gap-2 aria-disabled:opacity-40"
                aria-disabled={velocity === null}
                title={
                    velocity === null
                        ? "Select notes to set their velocity"
                        : "Velocity of the selected notes"
                }
            >
                <span className={SECTION_LABEL_CLASS}>Velocity</span>
                {/* The slider fills its parent, so this sets its width. */}
                <div className="w-32 shrink-0">
                    <Slider
                        min={1}
                        max={127}
                        step={1}
                        value={[velocity ?? 100]}
                        disabled={velocity === null}
                        onValueChange={(value) =>
                            onVelocityChange(
                                Array.isArray(value) ? value[0] : value
                            )
                        }
                    />
                </div>
                <span className="w-7 font-mono text-[11px] text-muted-foreground">
                    {velocity ?? "–"}
                </span>
            </div>

            <span className="ml-auto font-mono text-[11px] text-faint-foreground">
                {selected.length > 0
                    ? `${selected.length} of ${formatCount(notes.length, "note")}`
                    : formatCount(notes.length, "note")}
            </span>

            <div className="flex items-center gap-1">
                <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Quantize"
                    title={
                        selected.length > 0
                            ? "Quantize the selected notes to the grid (Q)"
                            : "Quantize every note to the grid (Q)"
                    }
                    disabled={notes.length === 0}
                    onClick={onQuantize}
                >
                    <Magnet />
                </Button>
                <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Delete the selected notes"
                    title="Delete the selected notes (⌫)"
                    disabled={selected.length === 0}
                    onClick={onDelete}
                >
                    <Trash2 />
                </Button>
            </div>
        </div>
    );
};
