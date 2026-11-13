import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuShortcut,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDaw } from "@/hooks/useDaw";
import {
    Blocks,
    Keyboard,
    KeyboardMusic,
    Library,
    SlidersVertical,
} from "lucide-react";

const LibraryPanelButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuCheckboxItem
            checked={daw.isLibraryOpen}
            onCheckedChange={daw.toggleLibrary}
            closeOnClick
        >
            <Library />
            Library
            <DropdownMenuShortcut>⌘L</DropdownMenuShortcut>
        </DropdownMenuCheckboxItem>
    );
};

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

const PianoRollPanelButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuCheckboxItem
            checked={daw.isPianoRollOpen}
            onCheckedChange={daw.togglePianoRoll}
            closeOnClick
        >
            <KeyboardMusic />
            Piano Roll
            <DropdownMenuShortcut>⌘P</DropdownMenuShortcut>
        </DropdownMenuCheckboxItem>
    );
};

const KeyboardButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuCheckboxItem
            checked={daw.isKeyboardOpen}
            onCheckedChange={daw.toggleKeyboard}
            closeOnClick
        >
            <Keyboard />
            Keyboard
            <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
        </DropdownMenuCheckboxItem>
    );
};

/** Duplicates the panel toggles, as a Logic-style View menu. */
export const ViewMenu = () => (
    <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="toggle" size="sm" />}>
            View
        </DropdownMenuTrigger>

        <DropdownMenuContent className="w-52">
            <LibraryPanelButton />
            <MixerPanelButton />
            <EffectsPanelButton />
            <PianoRollPanelButton />
            <KeyboardButton />
        </DropdownMenuContent>
    </DropdownMenu>
);
