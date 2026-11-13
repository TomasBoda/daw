import { useDawActions } from "@/hooks/useDaw";
import { getTrackSelectMode, useTrackDrag } from "@/hooks/useTrackDrag";
import { formatVolume } from "@/lib/daw/format";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { CSSProperties, memo, PointerEvent, RefObject } from "react";
import { LevelMeter } from "../TrackControls/LevelMeter";
import { MuteSoloButtons } from "../TrackControls/MuteSoloButtons";
import { PanKnob } from "../TrackControls/PanKnob";
import { TrackKindIcon } from "../TrackControls/TrackKindIcon";
import { TrackMenu } from "../TrackControls/TrackMenu";
import { TrackName } from "../TrackControls/TrackName";
import { VolumeSlider } from "../TrackControls/VolumeSlider";

interface SidebarTrackProps {
    track: Track;
    index: number;
    isSelected: boolean;
    isDragged: boolean;
    startDrag: ReturnType<typeof useTrackDrag>["startDrag"];
    ref?: RefObject<HTMLDivElement | null>;
}

/**
 * A track's header row: name, menu, mute and solo, fader, meter and pan.
 * Memoised, and its controls only read the DAW's actions, so a change to
 * another track, or to an effect, doesn't re-render every row.
 */
export const SidebarTrack = memo(function SidebarTrack({
    track,
    index,
    isSelected,
    isDragged,
    startDrag,
    ref,
}: SidebarTrackProps) {
    const { selectTrack } = useDawActions();

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        selectTrack(track.id, getTrackSelectMode(event));
        startDrag(event, track);
    };

    return (
        <div
            ref={ref}
            className={cn(
                "group relative flex h-20 flex-col justify-center gap-3 border-b border-white/5 pr-2.5 pl-4 select-none",
                isSelected ? "bg-white/5.5" : "hover:bg-white/2",
                isDragged && "opacity-45"
            )}
            style={{ "--track": track.color } as CSSProperties}
            onPointerDown={onPointerDown}
        >
            <span
                aria-hidden
                className={cn(
                    "absolute inset-y-0 left-0 bg-(--track) transition-[width]",
                    isSelected ? "w-1" : "w-0.75 opacity-80"
                )}
            />

            <div className="flex items-center gap-2">
                <span className="w-3.5 shrink-0 font-mono text-[10px] text-faint-foreground">
                    {track.isMaster ? "" : index + 1}
                </span>

                <TrackKindIcon track={track} className="-mr-0.5" />

                <TrackName
                    track={track}
                    className={cn(
                        "min-w-0 flex-1 truncate text-[13px] font-semibold",
                        !isSelected && "text-foreground/85"
                    )}
                />

                <TrackMenu track={track} />
                <MuteSoloButtons track={track} />
            </div>

            <div className="flex items-center gap-2 pl-5.5">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <VolumeSlider track={track} />
                    <LevelMeter trackId={track.id} />
                </div>

                <span className="w-12 shrink-0 text-right font-mono text-[10px] text-muted-foreground">
                    {formatVolume(track.volume)}
                </span>

                <PanKnob track={track} className="size-5.5" />
            </div>
        </div>
    );
});
