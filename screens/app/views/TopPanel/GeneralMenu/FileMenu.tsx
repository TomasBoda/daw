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

/** Opening, saving and bouncing the project. */
export const FileMenu = () => (
    <DropdownMenu>
        <DropdownMenuTrigger className={MENU_TRIGGER_CLASS}>
            File
        </DropdownMenuTrigger>

        <DropdownMenuContent className="w-52">
            <OpenButton />

            <DropdownMenuSeparator />

            <SaveButton />
            <SaveAsButton />

            <DropdownMenuSeparator />

            <BounceButton />
        </DropdownMenuContent>
    </DropdownMenu>
);
