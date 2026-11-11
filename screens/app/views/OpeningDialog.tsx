import { useDaw } from "@/hooks/useDaw";
import { useState } from "react";
import { BusyDialog } from "./BusyDialog";

/**
 * Shows a project opening that takes more than a moment, at startup too,
 * counting the audio files decoded so far. It can't be dismissed, since the
 * song is replaced once the audio has loaded.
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
            title={
                <>
                    Opening
                    <br />
                    &ldquo;{name}&rdquo;
                </>
            }
            description={
                total > 0 ? (
                    <>
                        Loading audio{" "}
                        <span className="font-mono">
                            {Math.min(loaded + 1, total)} of {total}
                        </span>
                    </>
                ) : (
                    "Reading the project."
                )
            }
        />
    );
};
