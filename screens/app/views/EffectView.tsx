import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import type { EffectEditorProps } from "@/lib/daw/effects/effect";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { Power } from "lucide-react";
import { ComponentProps, useCallback } from "react";
import { EffectKnob } from "./EffectKnob";

/**
 * Every effect is this tall, in a window or in the effects panel, so effects
 * line up side by side. It fits two rows of knobs, or the Equalizer's curve
 * above one row. A taller editor would be cut off.
 */
export const EFFECT_BODY_HEIGHT = 224;
/** The title bar's h-8. */
export const EFFECT_TITLE_HEIGHT = 32;

interface EffectViewProps {
    track: Track;
    effect: EffectInstance;
}

const DefaultEditor = ({ knobs }: EffectEditorProps) => (
    <div className="grid grid-cols-3 gap-x-3 gap-y-3">
        {Object.values(knobs)}
    </div>
);

interface EffectTitleBarProps extends EffectViewProps, ComponentProps<"div"> {
    title: string;
}

/** Bypass, then the title, then whatever `children` adds on the right. */
export const EffectTitleBar = ({
    track,
    effect,
    title,
    className,
    children,
    ...props
}: EffectTitleBarProps) => {
    const { toggleEffectBypass } = useDaw();
    const { name } = getEffectDefinition(effect.type);

    return (
        <div
            className={cn(
                "flex h-8 items-center gap-2 border-b border-black/40 bg-white/[0.035] px-1.5 shadow-[0_1px_0_oklch(1_0_0/0.03)] select-none",
                className
            )}
            {...props}
        >
            <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Bypass ${name}`}
                aria-pressed={effect.bypassed}
                title="Bypass"
                className={cn(
                    !effect.bypassed &&
                        "text-primary drop-shadow-[0_0_4px_var(--primary)] hover:text-primary"
                )}
                // Keeps a draggable title bar from starting a drag.
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => toggleEffectBypass(track.id, effect.id)}
            >
                <Power />
            </Button>
            <span className="flex-1 truncate text-center text-[12px] font-semibold tracking-tight">
                {title}
            </span>
            {children}
        </div>
    );
};

/** The effect's knobs and readouts, laid out by its editor. */
export const EffectBody = ({ track, effect }: EffectViewProps) => {
    const { setEffectValue, getEffectProcessor } = useDaw();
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
