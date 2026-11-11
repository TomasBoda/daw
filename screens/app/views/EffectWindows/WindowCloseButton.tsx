import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { X } from "lucide-react";

interface WindowCloseButtonProps {
    /** The effect's or instrument's id. */
    windowId: string;
    name: string;
}

export const WindowCloseButton = ({
    windowId,
    name,
}: WindowCloseButtonProps) => {
    const daw = useDaw();

    return (
        <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Close ${name}`}
            title="Close"
            // Keeps the title bar from starting a drag.
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => daw.closeEffectWindow(windowId)}
        >
            <X />
        </Button>
    );
};
