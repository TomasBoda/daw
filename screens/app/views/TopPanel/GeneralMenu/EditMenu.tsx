import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuShortcut,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDaw } from "@/hooks/useDaw";

const CopyButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={!daw.selectedRegionId}
            onClick={daw.copySelection}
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
            disabled={!daw.hasClipboard || !daw.selectedTrackId}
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

/** Everything in the part of the app last clicked: tracks, regions or notes. */
const SelectAllButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem onClick={daw.selectAll}>
            Select All
            <DropdownMenuShortcut>⌘A</DropdownMenuShortcut>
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
        <DropdownMenuTrigger render={<Button variant="toggle" size="sm" />}>
            Edit
        </DropdownMenuTrigger>

        <DropdownMenuContent className="w-56">
            <CopyButton />
            <PasteButton />
            <DeleteButton />
            <SelectAllButton />

            <DropdownMenuSeparator />

            <SplitAtPlayheadButton />
        </DropdownMenuContent>
    </DropdownMenu>
);
