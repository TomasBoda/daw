import { Tray } from "@/components/Tray";
import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { cn } from "@/lib/utils";
import { Pause, Play, SkipBack, Square } from "lucide-react";

const BackToStartButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Reset"
            title="Stop and go back to the beginning"
            disabled={daw.status !== "ready"}
            onClick={daw.reset}
        >
            <SkipBack className="fill-current" />
        </Button>
    );
};

const StopButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Stop"
            title="Stop and return to where playback started"
            disabled={daw.transportState === "stopped"}
            onClick={daw.stop}
        >
            <Square className="size-3.5 fill-current" />
        </Button>
    );
};

const PlayButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Play"
            title="Play (Space)"
            disabled={daw.status !== "ready"}
            className={cn(
                daw.transportState === "playing" &&
                    "bg-play/16 text-play hover:bg-play/22 hover:text-play"
            )}
            onClick={daw.play}
        >
            <Play className="fill-current" />
        </Button>
    );
};

const PauseButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Pause"
            title="Pause (Space)"
            disabled={daw.transportState !== "playing"}
            className={cn(
                daw.transportState === "paused" &&
                    "bg-primary/16 text-primary disabled:opacity-100"
            )}
            onClick={daw.pause}
        >
            <Pause className="fill-current" />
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
