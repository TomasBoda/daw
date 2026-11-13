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
import { canSaveProjectFolders } from "@/lib/daw/projectFiles";
import { ChangeEvent, useRef } from "react";

// No ⌘N, as browsers keep it for a new window and pages can't claim it.
const NewButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={daw.status !== "ready"}
            onClick={daw.newProject}
        >
            New
        </DropdownMenuItem>
    );
};

const OpenButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={daw.status !== "ready"}
            onClick={daw.openProject}
        >
            Open…
            <DropdownMenuShortcut>⌘O</DropdownMenuShortcut>
        </DropdownMenuItem>
    );
};

/**
 * For single-file `.daw` projects, such as one shared or saved before. Without
 * folders, Open takes these already. Menu items only render once the menu
 * opens, in the browser, so this can check for folder support.
 */
const OpenArchiveButton = () => {
    const daw = useDaw();

    if (!canSaveProjectFolders()) {
        return null;
    }

    return (
        <DropdownMenuItem
            disabled={daw.status !== "ready"}
            onClick={daw.openArchive}
        >
            Open Archive…
        </DropdownMenuItem>
    );
};

/** A single file holding the whole project, to send or move. Without folders, Save makes one already. */
const ExportArchiveButton = () => {
    const daw = useDaw();

    if (!canSaveProjectFolders()) {
        return null;
    }

    return (
        <DropdownMenuItem
            disabled={daw.status !== "ready"}
            onClick={daw.exportArchive}
        >
            Export Archive…
        </DropdownMenuItem>
    );
};

const SaveButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={daw.status !== "ready"}
            onClick={daw.saveProject}
        >
            Save
            <DropdownMenuShortcut>⌘S</DropdownMenuShortcut>
        </DropdownMenuItem>
    );
};

const SaveAsButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={daw.status !== "ready"}
            onClick={daw.saveProjectAs}
        >
            Save As…
            <DropdownMenuShortcut>⇧⌘S</DropdownMenuShortcut>
        </DropdownMenuItem>
    );
};

const BounceButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={daw.status !== "ready" || daw.isBouncing}
            onClick={() => daw.setBounceDialogOpen(true)}
        >
            Bounce…
            <DropdownMenuShortcut>⌘B</DropdownMenuShortcut>
        </DropdownMenuItem>
    );
};

/** Frees the browser storage the app uses, after asking. */
const ClearCacheButton = () => {
    const daw = useDaw();

    return (
        <DropdownMenuItem
            disabled={daw.status !== "ready"}
            onClick={daw.requestCacheClear}
        >
            Clear Audio Cache…
        </DropdownMenuItem>
    );
};

interface ImportButtonProps {
    onSelect: () => void;
}

const ImportButton = ({ onSelect }: ImportButtonProps) => {
    const daw = useDaw();

    return (
        <DropdownMenuItem disabled={daw.status !== "ready"} onClick={onSelect}>
            Import Audio Files…
        </DropdownMenuItem>
    );
};

/** Starting, opening, importing into, saving and bouncing the project. */
export const FileMenu = () => {
    const daw = useDaw();

    // Outside the menu, so it still exists after the menu closes.
    const inputRef = useRef<HTMLInputElement>(null);

    const handleFilesChange = (event: ChangeEvent<HTMLInputElement>) => {
        const files = [...(event.target.files ?? [])];

        // Without this, picking the same files again would not fire a change.
        event.target.value = "";
        daw.importAudioFiles(files);
    };

    return (
        <>
            <input
                ref={inputRef}
                type="file"
                accept="audio/*"
                multiple
                className="hidden"
                onChange={handleFilesChange}
            />
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={<Button variant="toggle" size="sm" />}
                >
                    File
                </DropdownMenuTrigger>

                <DropdownMenuContent className="w-52">
                    <NewButton />
                    <OpenButton />
                    <OpenArchiveButton />

                    <DropdownMenuSeparator />

                    <ImportButton onSelect={() => inputRef.current?.click()} />

                    <DropdownMenuSeparator />

                    <SaveButton />
                    <SaveAsButton />
                    <ExportArchiveButton />

                    <DropdownMenuSeparator />

                    <BounceButton />

                    <DropdownMenuSeparator />

                    <ClearCacheButton />
                </DropdownMenuContent>
            </DropdownMenu>
        </>
    );
};
