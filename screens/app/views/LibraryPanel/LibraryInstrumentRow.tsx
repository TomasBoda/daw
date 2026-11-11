import { Button } from "@/components/ui/button";
import { useDaw, useLibraryPreview } from "@/hooks/useDaw";
import type { InstrumentDefinition } from "@/lib/daw/instruments/instrument";
import { getInstrumentPreviewId } from "@/lib/daw/library/preview";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import {
    AudioLines,
    Check,
    LoaderCircle,
    Play,
    Plus,
    Square,
} from "lucide-react";

interface LibraryInstrumentRowProps {
    definition: InstrumentDefinition;
    /** The instrument track the instrument loads onto, if one is selected. */
    targetTrack: Track | null;
}

/**
 * An instrument in the library. Clicking it plays a few notes, its leading
 * button plays or stops them, and the trailing one loads it onto the selected
 * instrument track, or adds a new track playing it.
 */
export const LibraryInstrumentRow = ({
    definition,
    targetTrack,
}: LibraryInstrumentRowProps) => {
    const daw = useDaw();
    const preview = useLibraryPreview();

    const { type, name, description } = definition;
    const status =
        preview?.id === getInstrumentPreviewId(type) ? preview.status : null;
    const isLoaded = targetTrack?.instrument?.type === type;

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
                aria-label={status ? `Stop ${name}` : `Play ${name}`}
                title={status ? "Stop the preview" : "Play a preview"}
                className={cn(status && "text-primary hover:text-primary")}
                onClick={() =>
                    status
                        ? daw.stopLibraryPreview()
                        : daw.previewInstrument(type)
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
                onClick={() => daw.previewInstrument(type)}
            >
                <span
                    className={cn(
                        "flex items-center gap-1.5 truncate text-[13px] font-medium",
                        status ? "text-foreground" : "text-foreground/85"
                    )}
                >
                    <span className="truncate">{name}</span>

                    {status === "playing" && (
                        <AudioLines className="size-3 shrink-0 animate-pulse text-primary" />
                    )}
                </span>

                <span className="truncate text-[11px] text-faint-foreground">
                    {description}
                </span>
            </button>

            {isLoaded ? (
                <span
                    role="img"
                    aria-label={`${name} is on "${targetTrack.name}"`}
                    title={`Playing on "${targetTrack.name}"`}
                    className="flex size-6 shrink-0 items-center justify-center text-primary"
                >
                    <Check className="size-3.5" />
                </span>
            ) : (
                <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={
                        targetTrack
                            ? `Load ${name} onto the selected track`
                            : `Add an instrument track playing ${name}`
                    }
                    title={
                        targetTrack
                            ? `Load onto "${targetTrack.name}"`
                            : "Add as a new instrument track"
                    }
                    onClick={() => daw.loadLibraryInstrument(type)}
                >
                    <Plus />
                </Button>
            )}
        </li>
    );
};
