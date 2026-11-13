import { useDaw } from "@/hooks/useDaw";
import { BusyDialog } from "./BusyDialog";

/**
 * Shows a save that takes more than a moment, with a bar for the audio files
 * it copies into the project's folder, when it copies any.
 */
export const SavingDialog = () => {
    const daw = useDaw();
    const progress = daw.saveProgress;

    return (
        <BusyDialog
            open={daw.isSaving}
            label="Saving project"
            title={daw.projectName}
            step={progress ? "Copying audio files" : "Writing the project"}
            progress={
                progress && { done: progress.copied, total: progress.total }
            }
        />
    );
};
