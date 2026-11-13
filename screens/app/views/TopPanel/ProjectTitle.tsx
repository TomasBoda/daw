import { useDaw } from "@/hooks/useDaw";
import { cn } from "@/lib/utils";
import { FileMusic } from "lucide-react";

/**
 * The open project, in a readout the height of the trays beside it: its name,
 * and a dot while there are unsaved changes. The dot keeps its place when
 * hidden, so the name doesn't move on the first edit.
 */
export const ProjectTitle = () => {
    const { projectName, hasUnsavedChanges } = useDaw();

    return (
        <div
            className="flex h-8.5 max-w-52 min-w-0 items-center gap-2 rounded-lg well pr-3 pl-2.5"
            title={
                hasUnsavedChanges
                    ? `${projectName}: unsaved changes`
                    : `${projectName}: saved`
            }
        >
            <FileMusic className="size-3.5 shrink-0 text-faint-foreground" />

            <span className="truncate text-[12px] font-medium text-foreground/90">
                {projectName}
            </span>

            <span
                aria-hidden
                className={cn(
                    "size-1.5 shrink-0 rounded-full bg-foreground/60",
                    !hasUnsavedChanges && "hidden"
                )}
            />
        </div>
    );
};
