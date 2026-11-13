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
        <DisplayCell label="Bar" className="w-21">
            {formatBarsBeats(position, daw.bpm)}
        </DisplayCell>
    );
};

const ClockCell = () => {
    const position = usePlayhead();

    return (
        <DisplayCell label="Time" className="w-28">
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
    <div className="flex h-10 items-stretch rounded-lg well py-1">
        <BarsCell />
        <ClockCell />
        <TempoCell />
        <SignatureCell />
    </div>
);
