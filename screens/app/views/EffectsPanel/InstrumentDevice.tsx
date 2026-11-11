import type { Track } from "@/lib/daw/tracks";
import { InstrumentBody } from "../InstrumentView/InstrumentBody";
import { InstrumentTitleBar } from "../InstrumentView/InstrumentTitleBar";

interface InstrumentDeviceProps {
    track: Track;
}

/**
 * An instrument track's instrument, first in the effects panel because it
 * comes first in the signal path. It can be swapped, but not moved or removed.
 */
export const InstrumentDevice = ({ track }: InstrumentDeviceProps) => (
    <div
        role="group"
        aria-label={`${track.name} instrument`}
        className="shrink-0 overflow-hidden rounded-lg bg-card text-card-foreground shadow-[0_2px_8px_oklch(0_0_0/0.35)] ring-1 ring-white/8"
    >
        <InstrumentTitleBar track={track} />
        <InstrumentBody track={track} />
    </div>
);
