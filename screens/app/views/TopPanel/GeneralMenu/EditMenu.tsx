import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuShortcut,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDaw } from "@/hooks/useDaw";
import { MENU_TRIGGER_CLASS } from "./menuTriggerClass";

const CopyButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={!daw.selectedRegionId}
            onClick={daw.copySelectedRegion}
        >
            Copy
            <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
        </DropdownMenuItem>
    );
};

const PasteButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={!daw.hasCopiedRegion || !daw.selectedTrackId}
            onClick={daw.pasteAtPlayhead}
        >
            Paste
            <DropdownMenuShortcut>⌘V</DropdownMenuShortcut>
        </DropdownMenuItem>
    );
};

const DeleteButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={!daw.selectedTrackId}
            onClick={daw.deleteSelection}
        >
            Delete
            <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
        </DropdownMenuItem>
    );
};

const SplitAtPlayheadButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={!daw.selectedRegionId}
            onClick={daw.splitSelectedRegion}
        >
            Split at Playhead
            <DropdownMenuShortcut>⌘X</DropdownMenuShortcut>
        </DropdownMenuItem>
    );
};

/** Region and track editing, with the same shortcuts as the keyboard. */
export const EditMenu = () => (
    <DropdownMenu>
        <DropdownMenuTrigger className={MENU_TRIGGER_CLASS}>
            Edit
        </DropdownMenuTrigger>

        <DropdownMenuContent className="w-56">
            <CopyButton />
            <PasteButton />
            <DeleteButton />

            <DropdownMenuSeparator />

            <SplitAtPlayheadButton />
        </DropdownMenuContent>
    </DropdownMenu>
);
