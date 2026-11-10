import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuShortcut,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePlayhead, useDaw } from "@/hooks/useDaw";
import {
    formatBarsBeats,
    formatClock,
    MAX_BPM,
    MIN_BPM,
} from "@/lib/daw/timeline";
import {
    Blocks,
    Metronome,
    Pause,
    Play,
    SkipBack,
    SlidersVertical,
    Square,
} from "lucide-react";
import { ChangeEvent, FocusEvent, KeyboardEvent, useState } from "react";

const statusMessages = {
    loading: "Loading audio…",
    error: "Couldn't load the loops",
    ready: null,
};

const BPM_ARROW_STEP = 1;
const BPM_SHIFT_ARROW_STEP = 10;

const BpmField = () => {
    const { bpm, setBpm } = useDaw();
    /** What is being typed. Null while the field just shows the tempo. */
    const [draft, setDraft] = useState<string | null>(null);

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        setDraft(event.target.value.replace(/\D/g, ""));
    };

    const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
        const { value } = event.target;

        if (value !== "") {
            setBpm(Number(value));
        }

        setDraft(null);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.currentTarget.blur();
        } else if (event.key === "Escape") {
            // Blurring commits what the field holds, so put the tempo back.
            event.currentTarget.value = String(bpm);
            event.currentTarget.blur();
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();

            const step = event.shiftKey ? BPM_SHIFT_ARROW_STEP : BPM_ARROW_STEP;

            setBpm(bpm + (event.key === "ArrowUp" ? step : -step));
            setDraft(null);
        }
    };

    return (
        <div className="flex flex-col items-center">
            <input
                type="text"
                inputMode="numeric"
                maxLength={3}
                aria-label="Tempo in beats per minute"
                title={`Type a tempo from ${MIN_BPM} to ${MAX_BPM}, or use the up and down arrows`}
                className="w-10 rounded-sm bg-transparent text-center text-lg leading-6 outline-none hover:bg-muted focus:bg-muted"
                value={draft ?? bpm}
                onChange={handleChange}
                onFocus={(event) => event.target.select()}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
            />
            <span className="text-[10px] text-muted-foreground">BPM</span>
        </div>
    );
};

const PositionDisplay = () => {
    const position = usePlayhead();
    const { bpm } = useDaw();

    return (
        <div className="flex items-center gap-5 rounded-md border bg-background px-4 py-1.5 font-mono tabular-nums">
            <div className="flex w-16 flex-col items-center">
                <span className="text-lg leading-6">
                    {formatBarsBeats(position, bpm)}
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
            <BpmField />
        </div>
    );
};

const PanelToggles = () => {
    const { isMixerOpen, toggleMixer, isEffectsPanelOpen, toggleEffectsPanel } =
        useDaw();

    return (
        <>
            <Button
                size="icon-sm"
                variant={isMixerOpen ? "default" : "outline"}
                aria-label="Mixer"
                aria-pressed={isMixerOpen}
                title={isMixerOpen ? "Hide the mixer" : "Show the mixer"}
                onClick={toggleMixer}
            >
                <SlidersVertical />
            </Button>
            <Button
                size="icon-sm"
                variant={isEffectsPanelOpen ? "default" : "outline"}
                aria-label="Effects panel"
                aria-pressed={isEffectsPanelOpen}
                title={
                    isEffectsPanelOpen
                        ? "Hide the selected track's effects"
                        : "Show the selected track's effects"
                }
                onClick={toggleEffectsPanel}
            >
                <Blocks />
            </Button>
        </>
    );
};

const FileMenu = () => {
    const {
        status,
        projectName,
        hasUnsavedChanges,
        saveProject,
        saveProjectAs,
        openProject,
        bounceSong,
        isBouncing,
    } = useDaw();
    const isReady = status === "ready";
    const canBounce = isReady && !isBouncing;

    return (
        <div className="absolute left-4 flex items-center gap-2">
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={<Button size="sm" variant="outline" />}
                >
                    File
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-44">
                    <DropdownMenuItem disabled={!isReady} onClick={openProject}>
                        Open…
                        <DropdownMenuShortcut>⌘O</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem disabled={!isReady} onClick={saveProject}>
                        Save
                        <DropdownMenuShortcut>⌘S</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        disabled={!isReady}
                        onClick={saveProjectAs}
                    >
                        Save As…
                        <DropdownMenuShortcut>⇧⌘S</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        disabled={!canBounce}
                        onClick={() => bounceSong("wav")}
                    >
                        Bounce to WAV…
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        disabled={!canBounce}
                        onClick={() => bounceSong("mp3")}
                    >
                        Bounce to MP3…
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <PanelToggles />
            <span
                className="max-w-[min(10rem,calc(50vw-25rem))] truncate text-xs text-muted-foreground"
                title={hasUnsavedChanges ? "Unsaved changes" : undefined}
            >
                {projectName}
                {hasUnsavedChanges && " •"}
            </span>
        </div>
    );
};

export const TopPanel = () => {
    const {
        status,
        notice,
        transportState,
        play,
        pause,
        stop,
        reset,
        isMetronomeOn,
        toggleMetronome,
        isBouncing,
    } = useDaw();
    const isReady = status === "ready";
    const isPlaying = transportState === "playing";
    const statusMessage = isBouncing ? "Bouncing…" : statusMessages[status];

    return (
        <div className="relative flex h-20 w-full shrink-0 items-center justify-center gap-6 border-b bg-muted/50 px-4">
            <FileMenu />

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
                <Button
                    size="icon"
                    variant={isMetronomeOn ? "default" : "outline"}
                    aria-label="Metronome"
                    aria-pressed={isMetronomeOn}
                    title="Metronome (K)"
                    onClick={toggleMetronome}
                >
                    <Metronome />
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
