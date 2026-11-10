import { useDaw } from "@/hooks/useDaw";

const UnsavedChangesIndicator = () => {
    const daw = useDaw();

    if (!daw.hasUnsavedChanges) {
        return null;
    }

    return (
        <span className="size-1.5 shrink-0 rounded-full bg-primary shadow-[0_0_6px_var(--primary)]" />
    );
};

/** The project's name, with a dot while there are unsaved changes. */
export const ProjectTitle = () => {
    const daw = useDaw();

    return (
        <div
            className="ml-2 flex max-w-44 min-w-0 items-center gap-1.5"
            title={daw.hasUnsavedChanges ? "Unsaved changes" : "Saved"}
        >
            <span className="truncate text-[13px] font-medium text-foreground/90">
                {daw.projectName}
            </span>

            <UnsavedChangesIndicator />
        </div>
    );
};
