import { Button } from "@/components/ui/button";
import { usePlayhead, useDaw } from "@/hooks/useDaw";
import { BPM, formatBarsBeats, formatClock } from "@/lib/daw/timeline";
import { Pause, Play, SkipBack, Square } from "lucide-react";

const statusMessages = {
    loading: "Loading loops…",
    error: "Couldn't load the loops",
    ready: null,
};

const PositionDisplay = () => {
    const position = usePlayhead();

    return (
        <div className="flex items-center gap-5 rounded-md border bg-background px-4 py-1.5 font-mono tabular-nums">
            <div className="flex w-16 flex-col items-center">
                <span className="text-lg leading-6">
                    {formatBarsBeats(position)}
                </span>
                <span className="text-[10px] text-muted-foreground">
                    BAR.BEAT
                </span>
            </div>
            <div className="flex w-20 flex-col items-center">
                <span className="text-lg leading-6">
                    {formatClock(position)}
                </span>
                <span className="text-[10px] text-muted-foreground">TIME</span>
            </div>
            <div className="flex flex-col items-center">
                <span className="text-lg leading-6">{BPM}</span>
                <span className="text-[10px] text-muted-foreground">BPM</span>
            </div>
        </div>
    );
};

export const TopPanel = () => {
    const { status, notice, transportState, play, pause, stop, reset } =
        useDaw();
    const isReady = status === "ready";
    const isPlaying = transportState === "playing";
    const statusMessage = statusMessages[status];

    return (
        <div className="relative flex h-20 w-full shrink-0 items-center justify-center gap-6 border-b bg-muted/50 px-4">
            <div className="flex items-center gap-1">
                <Button
                    size="icon"
                    variant={isPlaying ? "default" : "outline"}
                    aria-label="Play"
                    title="Play"
                    disabled={!isReady}
                    onClick={play}
                >
                    <Play />
                </Button>
                <Button
                    size="icon"
                    variant={
                        transportState === "paused" ? "default" : "outline"
                    }
                    aria-label="Pause"
                    title="Pause"
                    disabled={!isPlaying}
                    onClick={pause}
                >
                    <Pause />
                </Button>
                <Button
                    size="icon"
                    variant="outline"
                    aria-label="Stop"
                    title="Stop and return to where playback started"
                    disabled={transportState === "stopped"}
                    onClick={stop}
                >
                    <Square />
                </Button>
                <Button
                    size="icon"
                    variant="outline"
                    aria-label="Reset"
                    title="Stop and go back to the beginning"
                    disabled={!isReady}
                    onClick={reset}
                >
                    <SkipBack />
                </Button>
            </div>

            <PositionDisplay />

            {statusMessage && (
                <span className="absolute right-4 text-xs text-muted-foreground">
                    {statusMessage}
                </span>
            )}

            {notice && (
                <span className="absolute right-4 max-w-60 truncate text-xs text-destructive">
                    {notice}
                </span>
            )}
        </div>
    );
};
