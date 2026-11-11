import { useDaw } from "@/hooks/useDaw";
import { formatStretch } from "@/lib/daw/format";
import { isTrackSilenced, type Region, type Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { ComponentProps, CSSProperties } from "react";
import { RegionNotes } from "./RegionNotes";
import { RegionWaveform } from "./RegionWaveform";
import { usePixelsPerSecond } from "./ScaleContext";

interface RegionBlockProps extends ComponentProps<"div"> {
    region: Region;
    /** The track whose colour and volume the block is drawn with. */
    track: Track;
    startTime: number;
    laneOffset: number;
}

/**
 * How a region looks: its name bar over its waveform, or its notes, in the
 * track colour.
 */
export const RegionBlock = ({
    region,
    track,
    startTime,
    laneOffset,
    className,
    children,
    ...props
}: RegionBlockProps) => {
    const { tracks } = useDaw();
    const pixelsPerSecond = usePixelsPerSecond();

    return (
        <div
            className={cn(
                "absolute inset-y-1 touch-none overflow-hidden rounded-[5px] border border-[color-mix(in_oklch,var(--region)_55%,black)] bg-[color-mix(in_oklch,var(--region)_24%,var(--background))] shadow-[0_1px_2px_oklch(0_0_0/0.4)] select-none",
                isTrackSilenced(track, tracks) && "opacity-45 saturate-[0.35]",
                className
            )}
            style={
                {
                    left: startTime * pixelsPerSecond,
                    width: region.duration * pixelsPerSecond,
                    transform: `translateY(${laneOffset}px)`,
                    "--region": track.color,
                } as CSSProperties
            }
            {...props}
        >
            <div className="flex h-4.25 items-center gap-1.5 bg-(--region) px-1.5 text-[11px] leading-none font-semibold text-black/75">
                <span className="min-w-0 truncate">{region.name}</span>

                {region.kind === "audio" && region.stretch !== 1 && (
                    <span
                        className="shrink-0 font-mono text-[10px] font-medium text-black/55"
                        title={`Stretched to ${formatStretch(region.stretch)} of its original length`}
                    >
                        {formatStretch(region.stretch)}
                    </span>
                )}
            </div>
            {region.kind === "audio" ? (
                <RegionWaveform region={region} volume={track.volume} />
            ) : (
                <RegionNotes region={region} />
            )}
            {children}
        </div>
    );
};
