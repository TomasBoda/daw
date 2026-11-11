import { ReactNode } from "react";

/** `EffectKnob`'s w-14, and the grid's gap-3 between knobs. */
const KNOB_WIDTH = 56;
const KNOB_GAP = 12;
/** As many rows of knobs as an effect's body has room for. */
const MAX_KNOB_ROWS = 3;

interface KnobGridProps {
    knobs: ReactNode[];
}

/**
 * Up to three knobs sit in one row. More fill up to three rows of two or more,
 * with a short last row centred. Effects without an editor of their own and
 * every instrument use it.
 */
export const KnobGrid = ({ knobs }: KnobGridProps) => {
    const columns =
        knobs.length <= MAX_KNOB_ROWS
            ? knobs.length
            : Math.ceil(knobs.length / MAX_KNOB_ROWS);

    return (
        <div
            className="flex flex-wrap justify-center gap-3"
            style={{ width: columns * KNOB_WIDTH + (columns - 1) * KNOB_GAP }}
        >
            {knobs}
        </div>
    );
};
