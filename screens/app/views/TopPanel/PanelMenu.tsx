import { Tray } from "@/components/Tray";
import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { Blocks, SlidersVertical } from "lucide-react";

const MixerPanelButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="toggle"
            className="size-7"
            aria-label="Mixer"
            aria-pressed={daw.isMixerOpen}
            title={
                daw.isMixerOpen ? "Hide the mixer (⌘M)" : "Show the mixer (⌘M)"
            }
            onClick={daw.toggleMixer}
        >
            <SlidersVertical />
        </Button>
    );
};

const EffectsPanelButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="toggle"
            className="size-7"
            aria-label="Effects panel"
            aria-pressed={daw.isEffectsPanelOpen}
            title={
                daw.isEffectsPanelOpen
                    ? "Hide the selected track's effects (⌘E)"
                    : "Show the selected track's effects (⌘E)"
            }
            onClick={daw.toggleEffectsPanel}
        >
            <Blocks />
        </Button>
    );
};

/** Switches the area below the tracks between the mixer and effects panel. */
export const PanelMenu = () => {
    return (
        <Tray>
            <MixerPanelButton />
            <EffectsPanelButton />
        </Tray>
    );
};
