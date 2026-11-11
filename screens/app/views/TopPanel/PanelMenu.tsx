import { Tray } from "@/components/Tray";
import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { Blocks, KeyboardMusic, Library, SlidersVertical } from "lucide-react";

const LibraryPanelButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="toggle"
            className="size-7"
            aria-label="Library"
            aria-pressed={daw.isLibraryOpen}
            title={
                daw.isLibraryOpen
                    ? "Hide the library (⌘L)"
                    : "Show the library (⌘L)"
            }
            onClick={daw.toggleLibrary}
        >
            <Library />
        </Button>
    );
};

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

const PianoRollPanelButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="toggle"
            className="size-7"
            aria-label="Piano roll"
            aria-pressed={daw.isPianoRollOpen}
            title={
                daw.isPianoRollOpen
                    ? "Hide the piano roll (⌘P)"
                    : "Show the selected instrument track's notes (⌘P)"
            }
            onClick={daw.togglePianoRoll}
        >
            <KeyboardMusic />
        </Button>
    );
};

/**
 * Shows or hides the library beside the tracks, and switches the area below
 * them between the mixer, effects panel and piano roll.
 */
export const PanelMenu = () => {
    return (
        <Tray>
            <LibraryPanelButton />
            <MixerPanelButton />
            <EffectsPanelButton />
            <PianoRollPanelButton />
        </Tray>
    );
};
