import { useDaw } from "@/hooks/useDaw";
import { BusyDialog } from "./BusyDialog";

/** Shows a save that takes more than a moment, counting audio it copies. */
export const SavingDialog = () => {
    const daw = useDaw();
    const progress = daw.saveProgress;

    return (
        <BusyDialog
            open={daw.isSaving}
            title="Saving…"
            description={
                progress ? (
                    <>
                        Copying audio{" "}
                        <span className="font-mono">
                            {Math.min(progress.copied + 1, progress.total)} of{" "}
                            {progress.total}
                        </span>
                    </>
                ) : (
                    "Writing the project."
                )
            }
        />
    );
};
