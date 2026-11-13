import { Tray } from "@/components/Tray";
import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { cn } from "@/lib/utils";
import { Pause, Play, SkipBack, Square } from "lucide-react";

/** Wider than the other tray buttons, as these are pressed the most. */
const TRANSPORT_BUTTON_CLASS = "w-9";

const BackToStartButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="toggle"
            aria-label="Reset"
            title="Stop and go back to the beginning"
            className={TRANSPORT_BUTTON_CLASS}
            disabled={daw.status !== "ready"}
            onClick={daw.reset}
        >
            <SkipBack className="size-3.5 fill-current" />
        </Button>
    );
};

const StopButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="toggle"
            aria-label="Stop"
            title="Stop and return to where playback started"
            className={TRANSPORT_BUTTON_CLASS}
            disabled={daw.transportState === "stopped"}
            onClick={daw.stop}
        >
            <Square className="size-3 fill-current" />
        </Button>
    );
};

const PlayButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="toggle"
            aria-label="Play"
            title="Play (Space)"
            disabled={daw.status !== "ready"}
            className={cn(
                TRANSPORT_BUTTON_CLASS,
                daw.transportState === "playing" &&
                    "bg-play/14 text-play hover:bg-play/20 hover:text-play"
            )}
            onClick={daw.play}
        >
            <Play className="size-3.5 fill-current" />
        </Button>
    );
};

const PauseButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="toggle"
            aria-label="Pause"
            // Lit while paused, when it can't be pressed again.
            aria-pressed={daw.transportState === "paused"}
            title="Pause (Space)"
            disabled={daw.transportState !== "playing"}
            className={cn(TRANSPORT_BUTTON_CLASS, "aria-pressed:opacity-100")}
            onClick={daw.pause}
        >
            <Pause className="size-3.5 fill-current" />
        </Button>
    );
};

/** The transport: reset, stop, play and pause. */
export const ControlMenu = () => {
    return (
        <Tray>
            <BackToStartButton />
            <StopButton />
            <PlayButton />
            <PauseButton />
        </Tray>
    );
};
