import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useDaw } from "@/hooks/useDaw";
import { MAX_VOLUME_DB, MIN_VOLUME_DB } from "@/lib/daw/timeline";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { LoaderCircle, Upload } from "lucide-react";
import {
    ChangeEvent,
    FocusEvent,
    KeyboardEvent,
    useRef,
    useState,
} from "react";

interface TrackControlProps {
    track: Track;
}

export const ImportAudioButton = ({ track }: TrackControlProps) => {
    const { importAudio } = useDaw();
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
            <Button
                size="icon-xs"
                variant="outline"
                aria-label={`Import audio into ${track.name}`}
                title="Import audio file"
                disabled={track.isImporting}
                onClick={() => inputRef.current?.click()}
            >
                {track.isImporting ? (
                    <LoaderCircle className="animate-spin" />
                ) : (
                    <Upload />
                )}
            </Button>
        </>
    );
};

const MAX_TRACK_NAME_LENGTH = 64;

interface TrackNameProps extends TrackControlProps {
    /** Applied to both the text and the input, so editing looks the same. */
    className?: string;
}

/** The track's name, which turns into an input when double-clicked. */
export const TrackName = ({ track, className }: TrackNameProps) => {
    const { renameTrack } = useDaw();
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

export const MuteSoloButtons = ({ track }: TrackControlProps) => {
    const { toggleTrackMute, toggleTrackSolo } = useDaw();

    return (
        <div className="flex items-center gap-1">
            <Button
                size="icon-xs"
                variant="outline"
                aria-label={`Mute ${track.name}`}
                aria-pressed={track.muted}
                className={cn(
                    track.muted &&
                        "border-sky-500 bg-sky-500 text-white hover:bg-sky-600 hover:text-white dark:bg-sky-500 dark:hover:bg-sky-600"
                )}
                onClick={() => toggleTrackMute(track.id)}
            >
                M
            </Button>
            {!track.isMaster && (
                <Button
                    size="icon-xs"
                    variant="outline"
                    aria-label={`Solo ${track.name}`}
                    aria-pressed={track.soloed}
                    className={cn(
                        track.soloed &&
                            "border-amber-400 bg-amber-400 text-black hover:bg-amber-500 hover:text-black dark:bg-amber-400 dark:hover:bg-amber-500"
                    )}
                    onClick={() => toggleTrackSolo(track.id)}
                >
                    S
                </Button>
            )}
        </div>
    );
};

interface VolumeSliderProps extends TrackControlProps {
    orientation?: "horizontal" | "vertical";
}

export const VolumeSlider = ({
    track,
    orientation = "horizontal",
}: VolumeSliderProps) => {
    const { setTrackVolume } = useDaw();

    return (
        <Slider
            aria-label={`${track.name} volume`}
            orientation={orientation}
            min={MIN_VOLUME_DB}
            max={MAX_VOLUME_DB}
            step={0.5}
            value={[track.volume]}
            onValueChange={(value) => {
                setTrackVolume(
                    track.id,
                    Array.isArray(value) ? value[0] : (value as number)
                );
            }}
        />
    );
};
