import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog";
import { LoaderCircle } from "lucide-react";

export interface BusyProgress {
    done: number;
    total: number;
}

interface ProgressBarProps {
    /** Null while how much there is to do isn't known yet. */
    progress: BusyProgress | null;
}

/** How far along the work is, or a fill that keeps crossing until it's known. */
const ProgressBar = ({ progress }: ProgressBarProps) => (
    <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress?.total}
        aria-valuenow={progress?.done}
        className="h-1 overflow-hidden rounded-full bg-white/9"
    >
        {progress ? (
            <div
                className="h-full rounded-full bg-foreground transition-[width] duration-200 ease-out"
                style={{
                    width: `${(progress.done / Math.max(progress.total, 1)) * 100}%`,
                }}
            />
        ) : (
            <div className="h-full w-2/5 animate-indeterminate rounded-full bg-foreground/70" />
        )}
    </div>
);

interface BusyDialogProps {
    open: boolean;
    /** What is happening, in a few words above the title: "Opening project". */
    label: string;
    /** What it is happening to: the project's name. */
    title: string;
    /** The step it is on. */
    step: string;
    /** How far that step is, once it can be counted. */
    progress: BusyProgress | null;
}

/**
 * Covers the app while a project saves or opens, so the song can't change
 * halfway: what is happening to which project, the step it is on, and a
 * progress bar with its count. It has no actions and can't be dismissed:
 * without an `onOpenChange`, Escape and clicks outside ask to close but the
 * open state never changes.
 */
export const BusyDialog = ({
    open,
    label,
    title,
    step,
    progress,
}: BusyDialogProps) => (
    <Dialog open={open} disablePointerDismissal>
        <DialogContent
            showCloseButton={false}
            className="gap-5 p-5 sm:max-w-96"
        >
            <div className="flex flex-col gap-2">
                <span className="label-caps text-faint-foreground">
                    {label}
                </span>
                <DialogTitle className="line-clamp-2 text-[17px] leading-snug break-words">
                    {title}
                </DialogTitle>
            </div>

            <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2">
                    <LoaderCircle className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
                    <DialogDescription className="text-[12px] leading-none">
                        {step}
                    </DialogDescription>
                    {progress && (
                        <span className="ml-auto font-mono text-[11px] leading-none text-muted-foreground">
                            {progress.done} of {progress.total}
                        </span>
                    )}
                </div>

                <ProgressBar progress={progress} />
            </div>
        </DialogContent>
    </Dialog>
);
