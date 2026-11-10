import { useDaw } from "@/hooks/useDaw";
import { formatPan, formatVolume } from "@/lib/daw/timeline";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { EffectSlots } from "./EffectSlots";
import { LevelMeter } from "./LevelMeter";
import {
    MuteSoloButtons,
    PanKnob,
    TrackName,
    VolumeSlider,
} from "./TrackControls";

interface ChannelStripProps {
    track: Track;
    /**
     * The effects panel shows the effects itself, and only ever holds the
     * selected track, so its strip has no slots and no selection highlight.
     */
    isInEffectsPanel?: boolean;
}

export const ChannelStrip = ({
    track,
    isInEffectsPanel = false,
}: ChannelStripProps) => {
    const { selectedTrackId, selectTrack } = useDaw();

    return (
        <div
            className={cn(
                "flex w-24 shrink-0 flex-col items-center gap-2 border-r px-2 py-3",
                !isInEffectsPanel &&
                    track.id === selectedTrackId &&
                    "bg-primary/10"
            )}
            onPointerDown={() => selectTrack(track.id)}
        >
            {!isInEffectsPanel && <EffectSlots track={track} />}

            <div className="flex items-center gap-1.5">
                <PanKnob track={track} className="size-7" />
                <span className="w-7 font-mono text-[10px] text-muted-foreground tabular-nums">
                    {!track.isMaster && formatPan(track.pan)}
                </span>
            </div>

            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                {formatVolume(track.volume)}
            </span>

            <div className="flex min-h-0 flex-1 gap-2">
                <VolumeSlider track={track} orientation="vertical" />
                <LevelMeter trackId={track.id} orientation="vertical" />
            </div>

            <MuteSoloButtons track={track} />

            <div className="flex w-full items-center justify-center gap-1.5">
                <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: track.color }}
                />
                <TrackName
                    track={track}
                    className="min-w-0 truncate text-xs font-medium"
                />
            </div>
        </div>
    );
};

export const BottomPanel = () => {
    const { tracks } = useDaw();

    return (
        <div className="flex h-96 min-h-72 w-full overflow-x-auto border-t bg-muted/50">
            {tracks.map((track) =>
                track.isMaster ? (
                    <div
                        key={track.id}
                        className="sticky right-0 z-10 ml-auto flex border-l bg-background"
                    >
                        <div className="flex bg-muted/50">
                            <ChannelStrip track={track} />
                        </div>
                    </div>
                ) : (
                    <ChannelStrip key={track.id} track={track} />
                )
            )}
        </div>
    );
};
