import { Slider } from "@/components/ui/slider";
import { useDawActions } from "@/hooks/useDaw";
import { MAX_VOLUME_DB, MIN_VOLUME_DB } from "@/lib/constants";
import type { TrackControlProps } from "./types";

interface VolumeSliderProps extends TrackControlProps {
    orientation?: "horizontal" | "vertical";
}

export const VolumeSlider = ({
    track,
    orientation = "horizontal",
}: VolumeSliderProps) => {
    const { setTrackVolume } = useDawActions();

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
