import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import { cn } from "@/lib/utils";
import { Power } from "lucide-react";
import { ComponentProps } from "react";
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
            className={cn(
                !effect.bypassed &&
                    "text-primary drop-shadow-[0_0_4px_var(--primary)] hover:text-primary"
            )}
            // Keeps a draggable title bar from starting a drag.
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onPowerButtonClick}
        >
            <Power />
        </Button>
    );
};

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
}: EffectTitleBarProps) => (
    <div
        className={cn(
            "flex h-8 items-center gap-2 border-b border-black/40 bg-white/[0.035] px-1.5 shadow-[0_1px_0_oklch(1_0_0/0.03)] select-none",
            className
        )}
        {...props}
    >
        <PowerButton track={track} effect={effect} />

        <span className="flex-1 truncate text-center text-[12px] font-semibold tracking-tight">
            {title}
        </span>

        {children}
    </div>
);
