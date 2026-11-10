import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuShortcut,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDaw } from "@/hooks/useDaw";
import { CopyPlus, Ellipsis, LoaderCircle, Trash2, Upload } from "lucide-react";
import { ChangeEvent, useRef } from "react";
import type { TrackControlProps } from "./types";

/** The track's ⋯ menu: importing audio, duplicating and deleting. */
export const TrackMenu = ({ track }: TrackControlProps) => {
    const { importAudio, duplicateTrack, requestTrackRemoval } = useDaw();
    // Outside the menu, so it still exists after the menu closes.
    const inputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];

        // Without this, picking the same file again would not fire a change.
        event.target.value = "";

        if (file) {
            importAudio(track.id, file);
        }
    };

    if (track.isMaster) {
        return null;
    }

    return (
        <>
            <input
                ref={inputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handleFileChange}
            />
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={
                        <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`${track.name} options`}
                            title="Track options"
                        />
                    }
                >
                    {track.isImporting ? (
                        <LoaderCircle className="animate-spin" />
                    ) : (
                        <Ellipsis />
                    )}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                        disabled={track.isImporting}
                        onClick={() => inputRef.current?.click()}
                    >
                        <Upload />
                        Import Audio File…
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => duplicateTrack(track.id)}>
                        <CopyPlus />
                        Duplicate Track
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onClick={() => requestTrackRemoval(track.id)}
                    >
                        <Trash2 />
                        Delete Track
                        <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </>
    );
};
