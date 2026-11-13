import { useDaw } from "@/hooks/useDaw";
import { useState } from "react";
import { BusyDialog } from "./BusyDialog";

/**
 * Shows a project opening that takes more than a moment, with a bar for the
 * audio files loaded so far. It can't be dismissed, since the song is
 * replaced once the audio has loaded.
 */
export const OpeningDialog = () => {
    const daw = useDaw();
    const opening = daw.openingProject;
    // Keeps the wording on screen while the dialog animates closed.
    const [shown, setShown] = useState(opening);

    if (opening !== null && opening !== shown) {
        setShown(opening);
    }

    const { name = "", loaded = 0, total = 0 } = shown ?? {};

    return (
        <BusyDialog
            open={opening !== null}
            label="Opening project"
            title={name}
            // Until the project is read, how much audio it has isn't known.
            step={total > 0 ? "Loading audio files" : "Reading the project"}
            progress={total > 0 ? { done: loaded, total } : null}
        />
    );
};
