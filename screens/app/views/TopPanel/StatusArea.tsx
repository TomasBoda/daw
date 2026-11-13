import { useDaw } from "@/hooks/useDaw";
import { CircleAlert, LoaderCircle } from "lucide-react";

const statusMessages = {
    loading: "Loading audio…",
    error: "Couldn't start a project",
    ready: null,
};

export const StatusArea = () => {
    const daw = useDaw();

    const statusMessage = daw.isBouncing
        ? "Bouncing…"
        : statusMessages[daw.status];

    if (daw.notice) {
        return (
            <div
                role="status"
                className="flex h-8.5 min-w-0 items-center gap-2 rounded-lg bg-destructive/10 pr-3 pl-2.5 text-[12px] text-destructive ring-1 ring-destructive/20 ring-inset"
            >
                <CircleAlert className="size-3.5 shrink-0" />
                <span className="truncate">{daw.notice}</span>
            </div>
        );
    }

    if (!statusMessage) {
        return null;
    }

    return (
        <div
            role="status"
            className="flex h-8.5 shrink-0 items-center gap-2 rounded-lg well pr-3 pl-2.5 text-[12px] text-muted-foreground"
        >
            {daw.status !== "error" && (
                <LoaderCircle className="size-3.5 animate-spin" />
            )}
            {statusMessage}
        </div>
    );
};
