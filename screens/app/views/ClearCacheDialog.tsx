import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useDaw } from "@/hooks/useDaw";
import { formatMegabytes } from "@/lib/daw/format";
import { CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * How much of the browser's storage this site uses, nearly all of it the
 * audio cache. Null until the browser answers, or where it can't say.
 */
const useStorageUsage = (isAsked: boolean) => {
    const [usage, setUsage] = useState<number | null>(null);

    useEffect(() => {
        if (!isAsked || !navigator.storage?.estimate) {
            return;
        }

        let isCurrent = true;

        navigator.storage
            .estimate()
            .then((estimate) => {
                if (isCurrent) {
                    setUsage(estimate.usage ?? null);
                }
            })
            .catch(() => undefined);

        return () => {
            isCurrent = false;
        };
    }, [isAsked]);

    return usage;
};

/**
 * Confirms File → Clear Audio Cache…, as it closes the open project and
 * starts the app over. Laid out like the other dialogs. Clear Cache has
 * focus, so Enter confirms and Escape cancels, until it is clearing.
 */
export const ClearCacheDialog = () => {
    const daw = useDaw();
    const clearRef = useRef<HTMLButtonElement>(null);
    const isOpen = daw.cacheClear !== null;
    const isClearing = daw.cacheClear === "clearing";
    const usage = useStorageUsage(isOpen);

    return (
        <Dialog
            open={isOpen}
            disablePointerDismissal={isClearing}
            onOpenChange={(open) => {
                if (!open) {
                    daw.cancelCacheClear();
                }
            }}
        >
            <DialogContent
                initialFocus={clearRef}
                showCloseButton={!isClearing}
                className="gap-5 overflow-hidden p-0 sm:max-w-108"
            >
                <DialogHeader className="px-5 pt-5">
                    <DialogTitle>Clear Audio Cache</DialogTitle>
                    <DialogDescription>
                        Deletes all the audio this app keeps in the browser to
                        open projects quickly, and forgets the recent project.
                        Projects saved on your computer aren&apos;t touched:
                        their audio is prepared again the next time they open.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-3 px-5">
                    <div className="flex items-center justify-between gap-3 rounded-lg well px-3 py-2.5">
                        <span className="text-[12px] text-muted-foreground">
                            Browser storage in use
                        </span>
                        <span className="font-mono text-[12px]">
                            {usage === null ? "–" : formatMegabytes(usage)}
                        </span>
                    </div>

                    <p className="flex items-start gap-1.5 text-[12px] leading-normal text-muted-foreground">
                        <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                        <span>
                            The open project closes and the app starts over.
                            {daw.hasUnsavedChanges && (
                                <span className="text-destructive">
                                    {" "}
                                    Unsaved changes to &ldquo;{daw.projectName}
                                    &rdquo; will be lost.
                                </span>
                            )}
                        </span>
                    </p>
                </div>

                <div className="flex items-center justify-end gap-2 border-t bg-black/15 px-5 py-3.5">
                    <Button
                        variant="ghost"
                        disabled={isClearing}
                        onClick={daw.cancelCacheClear}
                    >
                        Cancel
                    </Button>
                    <Button
                        ref={clearRef}
                        className="px-3.5"
                        disabled={isClearing}
                        onClick={daw.confirmCacheClear}
                    >
                        {isClearing ? "Clearing…" : "Clear Cache"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};
