import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useDaw } from "@/hooks/useDaw";
import { useRef, useState } from "react";

/**
 * Asks whether to save before a new or opened project replaces the song. Laid
 * out like the other dialogs, with Don't Save apart on the left as on macOS.
 * Save has focus, so Enter saves and Escape cancels.
 */
export const UnsavedChangesDialog = () => {
    const daw = useDaw();
    const saveRef = useRef<HTMLButtonElement>(null);
    // Keeps the wording on screen while the dialog animates closed.
    const [shown, setShown] = useState({ action: "", projectName: "" });
    const isOpen = daw.unsavedChangesAction !== null;

    if (
        daw.unsavedChangesAction !== null &&
        (daw.unsavedChangesAction !== shown.action ||
            daw.projectName !== shown.projectName)
    ) {
        setShown({
            action: daw.unsavedChangesAction,
            projectName: daw.projectName,
        });
    }

    return (
        <Dialog
            open={isOpen}
            onOpenChange={(open) => {
                if (!open) {
                    daw.cancelUnsavedChanges();
                }
            }}
        >
            <DialogContent
                initialFocus={saveRef}
                className="gap-5 overflow-hidden p-0 sm:max-w-104"
            >
                <DialogHeader className="px-5 pt-5">
                    <DialogTitle>
                        Save changes to &ldquo;{shown.projectName}&rdquo;?
                    </DialogTitle>
                    <DialogDescription>
                        Your changes will be lost if you {shown.action} without
                        saving.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex items-center gap-2 border-t bg-black/15 px-5 py-3.5">
                    <Button
                        variant="ghost"
                        className="mr-auto"
                        onClick={daw.discardAndContinue}
                    >
                        Don&apos;t Save
                    </Button>
                    <Button variant="ghost" onClick={daw.cancelUnsavedChanges}>
                        Cancel
                    </Button>
                    <Button
                        ref={saveRef}
                        className="px-3.5"
                        onClick={daw.saveAndContinue}
                    >
                        Save
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};
