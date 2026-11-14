import { useDaw } from "@/hooks/useDaw";
import type { AudioRegion } from "@/lib/daw/tracks";
import { getWaveformColumns } from "@/lib/daw/waveform";
import { useWaveformScale } from "./WaveformScaleContext";

interface RegionWaveformProps {
    region: AudioRegion;
}

export const RegionWaveform = ({ region }: RegionWaveformProps) => {
    const { getWaveform } = useDaw();
    const waveform = getWaveform(region.audioId);
    const waveformScale = useWaveformScale();
    const { start, width } = getWaveformColumns(region);

    if (!waveform) {
        return null;
    }

    return (
        <div className="absolute inset-x-0 top-4.5 bottom-px overflow-hidden">
            <svg
                aria-hidden
                className="size-full fill-(--region) opacity-90"
                viewBox={`${start} 0 ${width} 2`}
                preserveAspectRatio="none"
                // By the song's scale, so the loudest region fills its lane.
                style={{ transform: `scaleY(${waveformScale})` }}
            >
                <path d={waveform} />
            </svg>
        </div>
    );
};
