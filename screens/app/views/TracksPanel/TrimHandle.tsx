import { cn } from "@/lib/utils";

export type TrimEdge = "start" | "end";

interface TrimHandleProps {
    edge: TrimEdge;
}

export const TrimHandle = ({ edge }: TrimHandleProps) => (
    <div
        data-trim-edge={edge}
        className={cn(
            "absolute inset-y-0 w-[min(8px,25%)] cursor-ew-resize transition-colors hover:bg-white/20",
            edge === "start" ? "left-0" : "right-0"
        )}
    />
);
