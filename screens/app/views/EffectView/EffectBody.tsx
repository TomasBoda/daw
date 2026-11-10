import { useDaw } from "@/hooks/useDaw";
import { EFFECT_BODY_HEIGHT } from "@/lib/constants";
import type { EffectEditorProps } from "@/lib/daw/effects/effect";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import { cn } from "@/lib/utils";
import { useCallback } from "react";
import { EffectKnob } from "./EffectKnob";
import type { EffectViewProps } from "./types";

const DefaultEditor = ({ knobs }: EffectEditorProps) => (
    <div className="grid grid-cols-3 gap-x-3 gap-y-3">
        {Object.values(knobs)}
    </div>
);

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
                getProcessor={getProcessor}
            />
        </div>
    );
};
