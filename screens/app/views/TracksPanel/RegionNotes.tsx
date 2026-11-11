import { useDaw } from "@/hooks/useDaw";
import { getNoteTime, isNoteInRegion } from "@/lib/daw/midi";
import { getSecondsPerBeat } from "@/lib/daw/timeline";
import type { MidiRegion } from "@/lib/daw/tracks";

/** The fewest semitones the thumbnail spans, so a few notes aren't huge. */
const MIN_PITCH_SPAN = 12;

interface RegionNotesProps {
    region: MidiRegion;
}

/**
 * A MIDI region's notes as small bars, scaled to fit the pitches it uses, as
 * Logic draws them. Notes a trim hid aren't shown.
 */
export const RegionNotes = ({ region }: RegionNotesProps) => {
    const { bpm } = useDaw();
    const notes = region.notes.filter((note) =>
        isNoteInRegion(region, note, bpm)
    );

    if (notes.length === 0) {
        return null;
    }

    const pitches = notes.map(({ pitch }) => pitch);
    const middle = (Math.min(...pitches) + Math.max(...pitches)) / 2;
    const span = Math.max(
        Math.max(...pitches) - Math.min(...pitches) + 2,
        MIN_PITCH_SPAN
    );
    const top = middle + span / 2;
    const secondsPerBeat = getSecondsPerBeat(bpm);

    return (
        <div className="absolute inset-x-0 top-5.5 bottom-1.5 overflow-hidden">
            <svg
                aria-hidden
                className="size-full fill-(--region)"
                viewBox={`0 0 ${region.duration} ${span}`}
                preserveAspectRatio="none"
            >
                {notes.map((note) => (
                    <rect
                        key={note.id}
                        x={getNoteTime(region, note, bpm) - region.startTime}
                        y={top - note.pitch - 0.5}
                        width={note.duration * secondsPerBeat}
                        height={0.8}
                        opacity={0.55 + note.velocity * 0.45}
                    />
                ))}
            </svg>
        </div>
    );
};
