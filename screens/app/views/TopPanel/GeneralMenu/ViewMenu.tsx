import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuShortcut,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDaw } from "@/hooks/useDaw";
import { Blocks, SlidersVertical } from "lucide-react";
import { MENU_TRIGGER_CLASS } from "./menuTriggerClass";

const MixerPanelButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuCheckboxItem
            checked={daw.isMixerOpen}
            onCheckedChange={daw.toggleMixer}
            closeOnClick
        >
            <SlidersVertical />
            Mixer Panel
            <DropdownMenuShortcut>⌘M</DropdownMenuShortcut>
        </DropdownMenuCheckboxItem>
    );
};

const EffectsPanelButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuCheckboxItem
            checked={daw.isEffectsPanelOpen}
            onCheckedChange={daw.toggleEffectsPanel}
            closeOnClick
        >
            <Blocks />
            Effects Panel
            <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
        </DropdownMenuCheckboxItem>
    );
};

/** Duplicates the panel toggles, as a Logic-style View menu. */
export const ViewMenu = () => (
    <DropdownMenu>
        <DropdownMenuTrigger className={MENU_TRIGGER_CLASS}>
            View
        </DropdownMenuTrigger>

        <DropdownMenuContent className="w-52">
            <MixerPanelButton />
            <EffectsPanelButton />
        </DropdownMenuContent>
    </DropdownMenu>
);
