import { useDaw } from "@/hooks/useDaw";
import { WAVEFORM_COLUMNS_PER_SECOND } from "@/lib/constants";
import { volumeToGain } from "@/lib/daw/mixer";
import type { AudioRegion } from "@/lib/daw/tracks";

interface RegionWaveformProps {
    region: AudioRegion;
    /** Fader position in dB. */
    volume: number;
}

export const RegionWaveform = ({ region, volume }: RegionWaveformProps) => {
    const { getWaveform } = useDaw();
    const waveform = getWaveform(region.audioId);
    // The outline is traced from the original audio, so a stretched region
    // shows the stretch by spreading it over its own length.
    const visibleStart =
        (region.offset / region.stretch) * WAVEFORM_COLUMNS_PER_SECOND;
    const visibleWidth =
        (region.duration / region.stretch) * WAVEFORM_COLUMNS_PER_SECOND;

    if (!waveform) {
        return null;
    }

    return (
        <div className="absolute inset-x-0 top-4.5 bottom-px overflow-hidden">
            <svg
                aria-hidden
                className="size-full fill-(--region) opacity-90"
                viewBox={`${visibleStart} 0 ${visibleWidth} 2`}
                preserveAspectRatio="none"
                style={{ transform: `scaleY(${volumeToGain(volume)})` }}
            >
                <path d={waveform} />
            </svg>
        </div>
    );
};
