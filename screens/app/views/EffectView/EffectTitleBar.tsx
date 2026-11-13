import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import { cn } from "@/lib/utils";
import { Power } from "lucide-react";
import { ComponentProps } from "react";
import { DeviceTitleBar } from "./DeviceTitleBar";
import type { EffectViewProps } from "./types";

const PowerButton = ({ track, effect }: EffectViewProps) => {
    const daw = useDaw();
    const definition = getEffectDefinition(effect.type);

    const onPowerButtonClick = () => {
        daw.toggleEffectBypass(track.id, effect.id);
    };

    return (
        <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Bypass ${definition.name}`}
            aria-pressed={effect.bypassed}
            title="Bypass"
            // Bright while the effect is on, faint once bypassed.
            className={cn(
                effect.bypassed ? "text-faint-foreground" : "text-foreground"
            )}
            // Keeps a draggable title bar from starting a drag.
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onPowerButtonClick}
        >
            <Power />
        </Button>
    );
};

interface EffectTitleBarProps
    extends
        EffectViewProps,
        Omit<ComponentProps<typeof DeviceTitleBar>, "leading"> {}

/** Bypass, then the title, then whatever `children` adds on the right. */
export const EffectTitleBar = ({
    track,
    effect,
    ...props
}: EffectTitleBarProps) => (
    <DeviceTitleBar
        leading={<PowerButton track={track} effect={effect} />}
        {...props}
    />
);
