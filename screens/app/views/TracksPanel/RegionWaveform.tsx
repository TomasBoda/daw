import { useDaw } from "@/hooks/useDaw";
import { WAVEFORM_COLUMNS_PER_SECOND } from "@/lib/constants";
import { volumeToGain } from "@/lib/daw/mixer";
import type { Region } from "@/lib/daw/tracks";

interface RegionWaveformProps {
    region: Region;
    /** Fader position in dB. */
    volume: number;
}

export const RegionWaveform = ({ region, volume }: RegionWaveformProps) => {
    const { getWaveform } = useDaw();
    const waveform = getWaveform(region.audioId);
    const visibleStart = region.audioOffset * WAVEFORM_COLUMNS_PER_SECOND;
    const visibleWidth = region.duration * WAVEFORM_COLUMNS_PER_SECOND;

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
