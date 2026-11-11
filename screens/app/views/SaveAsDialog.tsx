import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDaw } from "@/hooks/useDaw";
import { FormEvent, useRef, useState } from "react";

/**
 * Names a project saved for the first time or as a copy, before the browser's
 * folder picker asks where it goes. A folder picker can't take a name, so the
 * name is asked here. Enter saves and Escape cancels.
 */
export const SaveAsDialog = () => {
    const daw = useDaw();
    const inputRef = useRef<HTMLInputElement>(null);
    const [name, setName] = useState("");
    const [shownFor, setShownFor] = useState<string | null>(null);
    const isOpen = daw.saveAsName !== null;

    // Starts from the suggested name each time the dialog opens.
    if (daw.saveAsName !== null && daw.saveAsName !== shownFor) {
        setShownFor(daw.saveAsName);
        setName(daw.saveAsName);
    }

    if (daw.saveAsName === null && shownFor !== null) {
        setShownFor(null);
    }

    const trimmed = name.trim();

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();

        if (trimmed) {
            daw.confirmSaveAs(trimmed);
        }
    };

    return (
        <Dialog
            open={isOpen}
            onOpenChange={(open) => {
                if (!open) {
                    daw.cancelSaveAs();
                }
            }}
        >
            <DialogContent
                initialFocus={inputRef}
                className="gap-5 overflow-hidden p-0 sm:max-w-104"
            >
                <form onSubmit={handleSubmit} className="contents">
                    <DialogHeader className="px-6 pt-6">
                        <DialogTitle>Save Project</DialogTitle>
                        <DialogDescription>
                            The project is saved as a folder of this name,
                            holding its audio. Choose where it goes next.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="px-6">
                        <Input
                            ref={inputRef}
                            value={name}
                            aria-label="Project name"
                            spellCheck={false}
                            onChange={(event) => setName(event.target.value)}
                            onFocus={(event) => event.target.select()}
                            className="h-9 bg-display focus-visible:border-white/20 focus-visible:ring-0"
                        />
                    </div>

                    <div className="flex items-center justify-end gap-3 border-t bg-surface/60 px-6 py-4">
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={daw.cancelSaveAs}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            className="px-4"
                            disabled={!trimmed}
                        >
                            Choose Location…
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
};
