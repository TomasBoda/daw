import { useDawActions } from "@/hooks/useDaw";
import { StateKey } from "./StateKey";
import type { TrackControlProps } from "./types";

export const MuteSoloButtons = ({ track }: TrackControlProps) => {
    const { toggleTrackMute, toggleTrackSolo } = useDawActions();

    return (
        <div className="flex items-center gap-1">
            <StateKey
                label={`Mute ${track.name}`}
                letter="M"
                isOn={track.muted}
                onClassName="bg-mute"
                onClick={() => toggleTrackMute(track.id)}
            />
            {!track.isMaster && (
                <StateKey
                    label={`Solo ${track.name}`}
                    letter="S"
                    isOn={track.soloed}
                    onClassName="bg-solo"
                    onClick={() => toggleTrackSolo(track.id)}
                />
            )}
        </div>
    );
};
