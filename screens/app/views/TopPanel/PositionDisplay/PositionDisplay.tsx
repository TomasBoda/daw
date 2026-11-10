import { usePlayhead, useDaw } from "@/hooks/useDaw";
import { BEATS_PER_BAR } from "@/lib/constants";
import { formatBarsBeats, formatClock } from "@/lib/daw/format";
import { BpmField } from "./BpmField";
import { DisplayCell } from "./DisplayCell";

// Only the bar and time cells read the playhead, so only they re-render on
// every frame during playback.
const BarsCell = () => {
    const position = usePlayhead();
    const daw = useDaw();

    return (
        <DisplayCell label="Bar" className="w-22">
            {formatBarsBeats(position, daw.bpm)}
        </DisplayCell>
    );
};

const ClockCell = () => {
    const position = usePlayhead();

    return (
        <DisplayCell label="Time" className="w-30">
            {formatClock(position)}
        </DisplayCell>
    );
};

const TempoCell = () => (
    <DisplayCell label="Tempo">
        <BpmField />
    </DisplayCell>
);

const SignatureCell = () => (
    <DisplayCell label="Signature">
        <span className="text-muted-foreground">{BEATS_PER_BAR}/4</span>
    </DisplayCell>
);

/** The song position and tempo, styled like a hardware display. */
export const PositionDisplay = () => (
    <div className="flex h-11 items-stretch rounded-lg bg-display py-1 shadow-[inset_0_1px_3px_oklch(0_0_0/0.6)] ring-1 ring-white/6">
        <BarsCell />
        <ClockCell />
        <TempoCell />
        <SignatureCell />
    </div>
);
