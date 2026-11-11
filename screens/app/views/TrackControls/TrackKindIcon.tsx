import { getInstrumentDefinition } from "@/lib/daw/instruments/registry";
import { cn } from "@/lib/utils";
import { AudioLines, Piano } from "lucide-react";
import type { TrackControlProps } from "./types";

interface TrackKindIconProps extends TrackControlProps {
    className?: string;
}

/** Tells audio and instrument tracks apart. The master shows none. */
export const TrackKindIcon = ({ track, className }: TrackKindIconProps) => {
    if (track.isMaster) {
        return null;
    }

    const Icon = track.kind === "instrument" ? Piano : AudioLines;
    const title = track.instrument
        ? `Instrument track: ${getInstrumentDefinition(track.instrument.type).name}`
        : "Audio track";

    return (
        <span
            role="img"
            aria-label={title}
            title={title}
            className={cn("shrink-0 text-faint-foreground", className)}
        >
            <Icon className="size-3" />
        </span>
    );
};
