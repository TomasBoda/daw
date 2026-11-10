import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog";
import { useDaw } from "@/hooks/useDaw";
import { LoaderCircle } from "lucide-react";

/**
 * Covers the app while a save writes, so the song can't change halfway. It
 * has no actions and can't be dismissed: without an `onOpenChange`, Escape and
 * clicks outside ask to close but the open state never changes.
 */
export const SavingDialog = () => {
    const daw = useDaw();

    return (
        <Dialog open={daw.isSaving} disablePointerDismissal>
            <DialogContent
                showCloseButton={false}
                className="w-auto gap-0 p-0 sm:max-w-72"
            >
                <div className="flex items-center gap-3 px-6 py-5">
                    <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
                    <div className="flex flex-col gap-0.5">
                        <DialogTitle>Saving…</DialogTitle>
                        <DialogDescription>
                            Writing the project and its audio.
                        </DialogDescription>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};
