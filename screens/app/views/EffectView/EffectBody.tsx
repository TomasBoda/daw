import { useDaw } from "@/hooks/useDaw";
import { EFFECT_BODY_HEIGHT } from "@/lib/constants";
import type { EffectEditorProps } from "@/lib/daw/effects/effect";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import { cn } from "@/lib/utils";
import { useCallback } from "react";
import { EffectKnob } from "./EffectKnob";
import type { EffectViewProps } from "./types";

/** `EffectKnob`'s w-14, and the editor's gap-3 between knobs. */
const KNOB_WIDTH = 56;
const KNOB_GAP = 12;
/** As many rows of knobs as the body has room for. */
const MAX_KNOB_ROWS = 3;

/**
 * Up to three knobs sit in one row. More fill up to three rows of two or more,
 * with a short last row centred.
 */
const DefaultEditor = ({ knobs }: EffectEditorProps) => {
    const list = Object.values(knobs);
    const columns =
        list.length <= MAX_KNOB_ROWS
            ? list.length
            : Math.ceil(list.length / MAX_KNOB_ROWS);

    return (
        <div
            className="flex flex-wrap justify-center gap-3"
            style={{ width: columns * KNOB_WIDTH + (columns - 1) * KNOB_GAP }}
        >
            {list}
        </div>
    );
};

/** The effect's knobs and readouts, laid out by its editor. */
export const EffectBody = ({ track, effect }: EffectViewProps) => {
    const { getEffectProcessor, setEffectValue } = useDaw();

    const definition = getEffectDefinition(effect.type);
    const Editor = definition.Editor ?? DefaultEditor;

    const getProcessor = useCallback(
        () => getEffectProcessor(effect.id),
        [getEffectProcessor, effect.id]
    );

    const knobs = Object.fromEntries(
        Object.entries(definition.params).map(([param, spec]) => [
            param,
            <EffectKnob
                key={param}
                spec={spec}
                value={effect.values[param]}
                onChange={(value) =>
                    setEffectValue(track.id, effect.id, param, value)
                }
            />,
        ])
    );

    return (
        <div
            className={cn(
                "flex items-center justify-center overflow-hidden p-4",
                effect.bypassed && "opacity-50"
            )}
            style={{ height: EFFECT_BODY_HEIGHT }}
        >
            <Editor
                values={effect.values}
                knobs={knobs}
                setValue={(param, value) =>
                    setEffectValue(track.id, effect.id, param, value)
                }
                getProcessor={getProcessor}
            />
        </div>
    );
};
