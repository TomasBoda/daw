import { useDawActions } from "@/hooks/useDaw";
import { cn } from "@/lib/utils";
import { FocusEvent, KeyboardEvent, useState } from "react";
import type { TrackControlProps } from "./types";

const MAX_TRACK_NAME_LENGTH = 64;

interface TrackNameProps extends TrackControlProps {
    /** Applied to both the text and the input, so editing looks the same. */
    className?: string;
}

/** The track's name, which turns into an input when double-clicked. */
export const TrackName = ({ track, className }: TrackNameProps) => {
    const { renameTrack } = useDawActions();
    const [isEditing, setIsEditing] = useState(false);

    // The master's name is fixed, like Logic's Stereo Out.
    if (track.isMaster) {
        return <span className={className}>{track.name}</span>;
    }

    const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
        renameTrack(track.id, event.target.value);
        setIsEditing(false);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.currentTarget.blur();
        } else if (event.key === "Escape") {
            // Blurring saves what the input holds, so put the name back.
            event.currentTarget.value = track.name;
            event.currentTarget.blur();
        }
    };

    if (isEditing) {
        return (
            <input
                autoFocus
                aria-label={`Name of ${track.name}`}
                defaultValue={track.name}
                maxLength={MAX_TRACK_NAME_LENGTH}
                // Sized to its text like the label it replaces, where supported.
                className={cn(
                    "field-sizing-content max-w-full min-w-0 bg-transparent p-0 outline-none",
                    className
                )}
                onFocus={(event) => event.target.select()}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
            />
        );
    }

    return (
        <button
            type="button"
            // The sidebar lets a drag start here, unlike on other buttons.
            data-track-name
            title="Double-click to rename"
            className={cn("text-left", className)}
            // A single click only selects the track, like the rest of the row.
            onDoubleClick={() => setIsEditing(true)}
            onClick={(event) => {
                // Enter or Space on the focused name, which has no double-click.
                if (event.detail === 0) {
                    setIsEditing(true);
                }
            }}
        >
            {track.name}
        </button>
    );
};
