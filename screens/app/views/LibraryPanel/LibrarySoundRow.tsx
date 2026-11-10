import { Button } from "@/components/ui/button";
import { useDaw, useLibraryPreview } from "@/hooks/useDaw";
import { formatSoundDetails } from "@/lib/daw/format";
import type { LibrarySound } from "@/lib/daw/library/library";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { AudioLines, LoaderCircle, Play, Plus, Square } from "lucide-react";

interface LibrarySoundRowProps {
    sound: LibrarySound;
    /** The track the add button puts the sound on, if one can take it. */
    targetTrack: Track | null;
}

/**
 * A sound in the library. Clicking it plays a preview from the start, its
 * leading button plays or stops it, and the trailing one adds it to a track.
 */
export const LibrarySoundRow = ({
    sound,
    targetTrack,
}: LibrarySoundRowProps) => {
    const daw = useDaw();
    const preview = useLibraryPreview();

    const status = preview?.soundId === sound.id ? preview.status : null;
    const details = formatSoundDetails(sound);

    return (
        <li
            className={cn(
                "group flex h-11 items-center gap-1 rounded-md pr-1 pl-1 transition-colors",
                status ? "bg-white/5.5" : "hover:bg-white/3"
            )}
        >
            <Button
                size="icon-xs"
                variant="ghost"
                aria-label={
                    status ? `Stop ${sound.name}` : `Play ${sound.name}`
                }
                title={status ? "Stop the preview" : "Play a preview"}
                className={cn(status && "text-primary hover:text-primary")}
                onClick={() =>
                    status
                        ? daw.stopLibraryPreview()
                        : daw.previewLibrarySound(sound)
                }
            >
                {status === "loading" ? (
                    <LoaderCircle className="animate-spin" />
                ) : status === "playing" ? (
                    <Square className="fill-current" />
                ) : (
                    <Play className="fill-current" />
                )}
            </Button>

            <button
                type="button"
                className="flex h-full min-w-0 flex-1 flex-col justify-center text-left"
                onClick={() => daw.previewLibrarySound(sound)}
            >
                <span
                    className={cn(
                        "flex items-center gap-1.5 truncate text-[13px] font-medium",
                        status ? "text-foreground" : "text-foreground/85"
                    )}
                >
                    <span className="truncate">{sound.name}</span>

                    {status === "playing" && (
                        <AudioLines className="size-3 shrink-0 animate-pulse text-primary" />
                    )}
                </span>

                {details && (
                    <span className="truncate font-mono text-[10px] text-faint-foreground">
                        {details}
                    </span>
                )}
            </button>

            <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Add ${sound.name} to the selected track`}
                title={
                    targetTrack
                        ? `Add to "${targetTrack.name}" at the playhead`
                        : "Select a track to add this sound to"
                }
                disabled={!targetTrack}
                onClick={() => daw.addLibrarySound(sound)}
            >
                <Plus />
            </Button>
        </li>
    );
};
