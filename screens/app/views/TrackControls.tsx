import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useDaw } from "@/hooks/useDaw";
import { MAX_VOLUME_DB, MIN_VOLUME_DB } from "@/lib/daw/timeline";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { LoaderCircle, Upload } from "lucide-react";
import { ChangeEvent, useRef } from "react";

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
