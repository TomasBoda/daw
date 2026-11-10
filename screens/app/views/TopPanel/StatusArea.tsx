import { useDaw } from "@/hooks/useDaw";
import { CircleAlert, LoaderCircle } from "lucide-react";

const statusMessages = {
    loading: "Loading audio…",
    error: "Couldn't load the project",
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
                className="flex max-w-full min-w-0 items-center gap-1.5 rounded-full bg-destructive/12 py-1 pr-3 pl-2 text-[12px] text-destructive ring-1 ring-destructive/25"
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
            className="flex items-center gap-1.5 rounded-full bg-muted py-1 pr-3 pl-2 text-[12px] text-muted-foreground ring-1 ring-white/6"
        >
            {daw.status !== "error" && (
                <LoaderCircle className="size-3.5 animate-spin text-primary" />
            )}
            {statusMessage}
        </div>
    );
};
