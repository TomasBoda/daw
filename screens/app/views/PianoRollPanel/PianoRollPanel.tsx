import { useDaw } from "@/hooks/useDaw";
import { BOTTOM_PANEL_HEIGHT } from "@/lib/constants";
import { KeyboardMusic } from "lucide-react";
import { PianoRoll } from "./PianoRoll";

/**
 * The third bottom panel, beside the mixer and effects panel: the selected
 * instrument track's notes in a piano roll.
 */
export const PianoRollPanel = () => {
    const { tracks, selectedTrackId } = useDaw();
    const track = tracks.find(({ id }) => id === selectedTrackId);

    return (
        <div
            // Shrinks like the mixer in a short window, before the track
            // lanes get too small.
            className="flex min-h-72 w-full flex-col border-t bg-surface"
            // Select All then takes the notes shown here.
            data-focus-area="pianoRoll"
            style={{ height: BOTTOM_PANEL_HEIGHT }}
        >
            {track?.kind === "instrument" ? (
                // Keyed, so each track opens at its own notes.
                <PianoRoll key={track.id} track={track} />
            ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 text-[12px] text-faint-foreground">
                    <KeyboardMusic className="size-5" />
                    Select an instrument track to edit its notes
                </div>
            )}
        </div>
    );
};
