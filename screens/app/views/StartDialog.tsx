import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useDaw } from "@/hooks/useDaw";
import { canSaveProjectFolders } from "@/lib/daw/projectFiles";
import {
    ChevronRight,
    CircleAlert,
    FolderOpen,
    History,
    type LucideIcon,
    Plus,
} from "lucide-react";
import { useState } from "react";

interface StartOptionProps {
    icon: LucideIcon;
    title: string;
    description: string;
    disabled: boolean;
    onClick: () => void;
}

/** One thing to start on: a row that is a single large button. */
const StartOption = ({
    icon: Icon,
    title,
    description,
    disabled,
    onClick,
}: StartOptionProps) => (
    <button
        type="button"
        disabled={disabled}
        className="group flex w-full items-center gap-3 rounded-lg bg-white/3 p-3 text-left ring-1 ring-white/8 transition-colors outline-none ring-inset hover:bg-white/7 active:bg-white/9 disabled:pointer-events-none disabled:opacity-45"
        onClick={onClick}
    >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-white/7 text-foreground/90 ring-1 ring-white/8 ring-inset">
            <Icon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[13px] font-medium">{title}</span>
            <span className="truncate text-[12px] text-muted-foreground">
                {description}
            </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-faint-foreground transition-colors group-hover:text-foreground" />
    </button>
);

/** Renders only while the dialog is open, so it can ask about the browser. */
const StartOptions = () => {
    const daw = useDaw();
    // Whatever is opening, nothing else can start meanwhile.
    const isBusy = daw.status !== "ready";

    return (
        <div className="flex flex-col gap-2 px-5 pb-5">
            {daw.recentProjectName !== null && (
                <StartOption
                    icon={History}
                    title={`Open “${daw.recentProjectName}”`}
                    description="The project you had open last."
                    disabled={isBusy}
                    onClick={daw.openRecentProject}
                />
            )}
            <StartOption
                icon={FolderOpen}
                title="Open Existing Project…"
                description={
                    canSaveProjectFolders()
                        ? "Choose a project folder on this computer."
                        : "Choose a project archive on this computer."
                }
                disabled={isBusy}
                onClick={daw.openProject}
            />
            <StartOption
                icon={Plus}
                title="Create New Project"
                description="Start empty and choose its tracks."
                disabled={isBusy}
                onClick={daw.chooseNewProject}
            />

            {/* The control bar's notices are dimmed behind the dialog. */}
            {daw.notice && (
                <p
                    role="status"
                    className="flex items-start gap-1.5 pt-1 text-[12px] text-destructive"
                >
                    <CircleAlert className="mt-px size-3.5 shrink-0" />
                    {daw.notice}
                </p>
            )}
        </div>
    );
};

/**
 * What the app opens on: the project that was open last, when there is one
 * and it is still where it was, another project, or a new one. Nothing opens
 * by itself. It can't be dismissed, as there is no project behind it: without
 * an `onOpenChange`, Escape and clicks outside ask to close but the open
 * state never changes.
 */
export const StartDialog = () => {
    const { isStartDialogOpen, recentProjectName } = useDaw();
    // Keeps the recent project on screen while the dialog animates closed.
    const [hasRecent, setHasRecent] = useState(false);

    if (isStartDialogOpen && hasRecent !== (recentProjectName !== null)) {
        setHasRecent(recentProjectName !== null);
    }

    return (
        <Dialog open={isStartDialogOpen} disablePointerDismissal>
            <DialogContent
                showCloseButton={false}
                className="gap-4 overflow-hidden p-0 sm:max-w-104"
            >
                <DialogHeader className="px-5 pt-5">
                    <DialogTitle>Start</DialogTitle>
                    <DialogDescription>
                        {hasRecent
                            ? "Pick up where you left off, open another project or start a new one."
                            : "Open a project or start a new one."}
                    </DialogDescription>
                </DialogHeader>

                <StartOptions />
            </DialogContent>
        </Dialog>
    );
};
