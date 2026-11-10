import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { Plus, Trash2 } from "lucide-react";
import { ChannelStrip } from "./BottomPanel";
import { EffectMenu } from "./EffectSlots";
import {
    EFFECT_BODY_HEIGHT,
    EFFECT_TITLE_HEIGHT,
    EffectBody,
    EffectTitleBar,
} from "./EffectView";

/** An effect with its top and bottom border. */
const DEVICE_HEIGHT = EFFECT_TITLE_HEIGHT + EFFECT_BODY_HEIGHT + 2;
/** The list's p-2 above and below, plus the panel's top border. */
const PANEL_HEIGHT = DEVICE_HEIGHT + 16 + 1;

interface EffectDeviceProps {
    track: Track;
    effect: EffectInstance;
}

const EffectDevice = ({ track, effect }: EffectDeviceProps) => {
    const { removeEffect } = useDaw();
    const { name } = getEffectDefinition(effect.type);

    return (
        <div
            role="group"
            aria-label={`${track.name} ${name}`}
            className="shrink-0 overflow-hidden rounded-lg bg-card text-card-foreground shadow-[0_2px_8px_oklch(0_0_0/0.35)] ring-1 ring-white/8"
        >
            <EffectTitleBar track={track} effect={effect} title={name}>
                <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Remove ${name}`}
                    title="Remove effect"
                    onClick={() => removeEffect(track.id, effect.id)}
                >
                    <Trash2 />
                </Button>
            </EffectTitleBar>

            <EffectBody track={track} effect={effect} />
        </div>
    );
};

/** Every effect of the selected track side by side, in chain order. */
export const EffectsPanel = () => {
    const { tracks, selectedTrackId, addEffect } = useDaw();
    const track = tracks.find(({ id }) => id === selectedTrackId);

    return (
        <div
            className="flex w-full shrink-0 border-t border-black/50 bg-surface shadow-[inset_0_1px_0_oklch(1_0_0/0.04)]"
            style={{ height: PANEL_HEIGHT }}
        >
            {track ? (
                <ChannelStrip track={track} isInEffectsPanel />
            ) : (
                // Keeps the strip's place, so the panel doesn't jump on select.
                <div className="w-24 shrink-0 border-r border-black/40" />
            )}

            {track ? (
                <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto overflow-y-hidden p-2">
                    {track.effects.map((effect) => (
                        <EffectDevice
                            key={effect.id}
                            track={track}
                            effect={effect}
                        />
                    ))}

                    <EffectMenu
                        label={`Add effect to ${track.name}`}
                        className="flex w-28 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/12 text-[12px] font-medium text-faint-foreground transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary"
                        onSelect={(type) => addEffect(track.id, type)}
                    >
                        <Plus className="size-4" />
                        Add effect
                    </EffectMenu>
                </div>
            ) : (
                <div className="flex flex-1 items-center justify-center text-[12px] text-faint-foreground">
                    Select a track to see its effects
                </div>
            )}
        </div>
    );
};
