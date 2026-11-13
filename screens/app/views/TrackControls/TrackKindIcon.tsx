import { getInstrumentDefinition } from "@/lib/daw/instruments/registry";
import { cn } from "@/lib/utils";
import { AudioLines, Merge, Piano } from "lucide-react";
import type { TrackControlProps } from "./types";

interface TrackKindIconProps extends TrackControlProps {
    className?: string;
}

/**
 * Tells audio, instrument and bus tracks apart, in the track's colour. The
 * master shows none.
 */
export const TrackKindIcon = ({ track, className }: TrackKindIconProps) => {
    if (track.isMaster) {
        return null;
    }

    const Icon = { audio: AudioLines, instrument: Piano, bus: Merge }[
        track.kind
    ];
    const title = {
        audio: "Audio track",
        instrument: `Instrument track: ${track.instrument ? getInstrumentDefinition(track.instrument.type).name : ""}`,
        bus: "Bus track",
    }[track.kind];

    return (
        <span
            role="img"
            aria-label={title}
            title={title}
            className={cn("shrink-0", className)}
            // In the track's own colour, like its stripe and its regions.
            style={{ color: track.color }}
        >
            <Icon className="size-3" />
        </span>
    );
};
