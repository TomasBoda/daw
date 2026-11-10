import { MAX_VOLUME_DB, MIN_VOLUME_DB } from "@/lib/constants";

/** Evenly spaced on the fader's linear dB travel, so they never crowd. */
const SCALE_MARKS = [0, -12, -24, -36, -48, -60];
/** Half the fader cap's h-4: its centre stops this far from either end. */
const FADER_CAP_HALF = 8;

/**
 * Where a level sits along the fader's travel, so the marks line up with the
 * centre of the cap rather than the ends of the track.
 */
const getScaleTop = (db: number) => {
    const position = (db - MIN_VOLUME_DB) / (MAX_VOLUME_DB - MIN_VOLUME_DB);

    return `calc(${FADER_CAP_HALF}px + ${1 - position} * (100% - ${FADER_CAP_HALF * 2}px))`;
};

export const FaderScale = () => (
    <div
        aria-hidden
        className="relative w-4 font-mono text-[8px] leading-none text-faint-foreground"
    >
        {SCALE_MARKS.map((db) => (
            <span
                key={db}
                className="absolute right-0 -translate-y-1/2"
                style={{ top: getScaleTop(db) }}
            >
                {db === MIN_VOLUME_DB ? "∞" : Math.abs(db)}
            </span>
        ))}
    </div>
);
