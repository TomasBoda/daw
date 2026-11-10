import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useDaw } from "@/hooks/useDaw";
import type { Track } from "@/lib/daw/tracks";
import { useRef, useState } from "react";

const countLabel = (count: number, noun: string) =>
    `${count} ${noun}${count === 1 ? "" : "s"}`;

/**
 * Asks before deleting a track that holds audio, as there's no undo. Laid out
 * like the Bounce dialog. Delete has focus, so Enter confirms and Escape
 * cancels.
 */
export const RemoveTrackDialog = () => {
    const { trackPendingRemoval, confirmTrackRemoval, cancelTrackRemoval } =
        useDaw();
    const deleteRef = useRef<HTMLButtonElement>(null);
    // Keeps the track on screen while the dialog animates closed.
    const [shownTrack, setShownTrack] = useState<Track | null>(null);

    if (trackPendingRemoval && trackPendingRemoval !== shownTrack) {
        setShownTrack(trackPendingRemoval);
    }

    const track = trackPendingRemoval ?? shownTrack;

    return (
        <Dialog
            open={trackPendingRemoval !== null}
            onOpenChange={(isOpen) => {
                if (!isOpen) {
                    cancelTrackRemoval();
                }
            }}
        >
            <DialogContent
                initialFocus={deleteRef}
                className="gap-5 overflow-hidden p-0 sm:max-w-[26rem]"
            >
                <DialogHeader className="px-6 pt-6">
                    <DialogTitle>Delete Track</DialogTitle>
                    <DialogDescription>
                        Its regions and effects are deleted with it. This
                        can&apos;t be undone.
                    </DialogDescription>
                </DialogHeader>

                {track && (
                    <div className="mx-6 flex items-center gap-2.5 rounded-lg bg-display px-3 py-2.5 ring-1 ring-white/6">
                        <span
                            className="h-7 w-1 shrink-0 rounded-full"
                            style={{ backgroundColor: track.color }}
                        />
                        <div className="flex min-w-0 flex-col">
                            <span className="truncate text-[13px] font-semibold">
                                {track.name}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                                {countLabel(track.regions.length, "region")} ·{" "}
                                {countLabel(track.effects.length, "effect")}
                            </span>
                        </div>
                    </div>
                )}

                <div className="flex items-center justify-end gap-3 border-t bg-surface/60 px-6 py-4">
                    <Button variant="ghost" onClick={cancelTrackRemoval}>
                        Cancel
                    </Button>
                    <Button
                        ref={deleteRef}
                        className="px-4"
                        onClick={confirmTrackRemoval}
                    >
                        Delete
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};
