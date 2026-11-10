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
 * Offers to open the last project again after a reload. The browser forgets
 * its permission to the file, and only asks again from a click, so this click
 * is what lets it. Reopen has focus, so Enter reopens; Escape starts a new
 * project instead.
 */
export const ReopenProjectDialog = () => {
    const daw = useDaw();
    const reopenRef = useRef<HTMLButtonElement>(null);
    // Keeps the name on screen while the dialog animates closed.
    const [shownName, setShownName] = useState("");

    if (daw.projectToReopen !== null && daw.projectToReopen !== shownName) {
        setShownName(daw.projectToReopen);
    }

    return (
        <Dialog
            open={daw.projectToReopen !== null}
            onOpenChange={(isOpen) => {
                if (!isOpen) {
                    daw.declineReopenProject();
                }
            }}
        >
            <DialogContent
                initialFocus={reopenRef}
                showCloseButton={false}
                className="gap-5 overflow-hidden p-0 sm:max-w-104"
            >
                <DialogHeader className="px-6 pt-6">
                    <DialogTitle>Reopen &ldquo;{shownName}&rdquo;?</DialogTitle>
                    <DialogDescription>
                        It was open when you left. The browser needs your
                        permission to open its file again.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex items-center justify-end gap-3 border-t bg-surface/60 px-6 py-4">
                    <Button variant="ghost" onClick={daw.declineReopenProject}>
                        New Project
                    </Button>
                    <Button
                        ref={reopenRef}
                        className="px-4"
                        onClick={daw.reopenProject}
                    >
                        Reopen
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};
