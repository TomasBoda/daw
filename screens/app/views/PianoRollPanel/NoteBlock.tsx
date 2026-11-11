import { PIANO_ROLL_ROW_HEIGHT } from "@/lib/constants";
import { formatPitch } from "@/lib/daw/format";
import { HIGHEST_PITCH } from "@/lib/daw/midi";
import type { PlacedNote } from "@/lib/daw/noteEdits";
import { cn } from "@/lib/utils";
import { CSSProperties } from "react";

interface NoteBlockProps {
    note: PlacedNote;
    pixelsPerSecond: number;
    isSelected: boolean;
}

/**
 * A note in the piano roll, in the track's colour, darker the softer it's
 * played. Its edges resize it; anywhere else moves it.
 */
export const NoteBlock = ({
    note,
    pixelsPerSecond,
    isSelected,
}: NoteBlockProps) => (
    <div
        data-note-key={note.key}
        title={`${formatPitch(note.pitch)} · velocity ${Math.round(note.note.velocity * 127)}`}
        className={cn(
            "absolute cursor-grab rounded-[3px] border border-black/45 bg-[color-mix(in_oklch,var(--track)_var(--level),black)] shadow-[inset_0_1px_0_oklch(1_0_0/0.25)] active:cursor-grabbing",
            isSelected &&
                "z-1 bg-[color-mix(in_oklch,var(--track)_var(--level),white)] ring-[1.5px] ring-white"
        )}
        style={
            {
                left: note.time * pixelsPerSecond,
                top: (HIGHEST_PITCH - note.pitch) * PIANO_ROLL_ROW_HEIGHT,
                width: Math.max(note.duration * pixelsPerSecond, 3),
                height: PIANO_ROLL_ROW_HEIGHT,
                "--level": `${55 + note.note.velocity * 45}%`,
            } as CSSProperties
        }
    >
        <span
            data-note-edge="start"
            className="absolute inset-y-0 left-0 w-[min(6px,30%)] cursor-ew-resize"
        />
        <span
            data-note-edge="end"
            className="absolute inset-y-0 right-0 w-[min(6px,30%)] cursor-ew-resize"
        />
    </div>
);
