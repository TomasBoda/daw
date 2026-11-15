import {
    getSecondsPerBar,
    getSecondsPerBarBeat,
    type TimeSignature,
} from "@/lib/daw/timeline";

/** Ruler numbers and grid lines thin out below these spacings. */
export const MIN_LABEL_SPACING = 32;
const MIN_BAR_LINE_SPACING = 12;
const MIN_BEAT_LINE_SPACING = 6;

export const getBarPixels = (
    bpm: number,
    signature: TimeSignature,
    pixelsPerSecond: number
) => getSecondsPerBar(bpm, signature) * pixelsPerSecond;
export const getBeatPixels = (
    bpm: number,
    signature: TimeSignature,
    pixelsPerSecond: number
) => getSecondsPerBarBeat(bpm, signature) * pixelsPerSecond;

/** Every how many bars to mark, so marks never get closer than `spacing`. */
export const getBarStep = (barPixels: number, spacing: number) => {
    let step = 1;

    while (barPixels * step < spacing) {
        step *= 2;
    }

    return step;
};

/** Bar lines, with fainter beat lines between them while there's room. */
export const getGridStyle = (
    bpm: number,
    signature: TimeSignature,
    pixelsPerSecond: number
) => {
    const barPixels = getBarPixels(bpm, signature, pixelsPerSecond);
    const beatPixels = getBeatPixels(bpm, signature, pixelsPerSecond);
    const barLines = `${barPixels * getBarStep(barPixels, MIN_BAR_LINE_SPACING)}px 100%`;

    if (beatPixels < MIN_BEAT_LINE_SPACING) {
        return {
            backgroundImage:
                "linear-gradient(to right, oklch(1 0 0 / 7%) 1px, transparent 1px)",
            backgroundSize: barLines,
        };
    }

    return {
        backgroundImage:
            "linear-gradient(to right, oklch(1 0 0 / 7%) 1px, transparent 1px), linear-gradient(to right, oklch(1 0 0 / 3%) 1px, transparent 1px)",
        backgroundSize: `${barLines}, ${beatPixels}px 100%`,
    };
};

/** Short ticks along the bottom of the ruler, on beats while there's room. */
export const getRulerTicksStyle = (
    bpm: number,
    signature: TimeSignature,
    pixelsPerSecond: number
) => {
    const beatPixels = getBeatPixels(bpm, signature, pixelsPerSecond);
    const barPixels = getBarPixels(bpm, signature, pixelsPerSecond);
    const tickSpacing =
        beatPixels >= MIN_BEAT_LINE_SPACING
            ? beatPixels
            : barPixels * getBarStep(barPixels, MIN_BAR_LINE_SPACING);

    return {
        backgroundImage:
            "linear-gradient(to right, oklch(1 0 0 / 16%) 1px, transparent 1px)",
        backgroundSize: `${tickSpacing}px 5px`,
        backgroundPosition: "0 100%",
        backgroundRepeat: "repeat-x",
    };
};
