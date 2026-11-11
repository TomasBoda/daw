import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog";
import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

interface BusyDialogProps {
    open: boolean;
    title: ReactNode;
    description: ReactNode;
}

/**
 * Covers the app while a project saves or opens, so the song can't change
 * halfway. It has no actions and can't be dismissed: without an
 * `onOpenChange`, Escape and clicks outside ask to close but the open state
 * never changes.
 */
export const BusyDialog = ({ open, title, description }: BusyDialogProps) => (
    <Dialog open={open} disablePointerDismissal>
        <DialogContent
            showCloseButton={false}
            className="w-auto gap-0 p-0 sm:max-w-80"
        >
            <div className="flex items-center gap-3 px-6 py-5">
                <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
                <div className="flex min-w-0 flex-col gap-0.5">
                    <DialogTitle className="break-words">{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </div>
            </div>
        </DialogContent>
    </Dialog>
);
