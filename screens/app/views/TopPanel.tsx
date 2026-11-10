import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuShortcut,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePlayhead, useDaw } from "@/hooks/useDaw";
import {
    BEATS_PER_BAR,
    formatBarsBeats,
    formatClock,
    MAX_BPM,
    MIN_BPM,
} from "@/lib/daw/timeline";
import { cn } from "@/lib/utils";
import {
    Blocks,
    ChevronDown,
    CircleAlert,
    LoaderCircle,
    Metronome,
    Pause,
    Play,
    SkipBack,
    SlidersVertical,
    Square,
} from "lucide-react";
import {
    ChangeEvent,
    FocusEvent,
    KeyboardEvent,
    ReactNode,
    useState,
} from "react";
import { BounceDialog } from "./BounceDialog";

const statusMessages = {
    loading: "Loading audio…",
    error: "Couldn't load the loops",
    ready: null,
};

const BPM_ARROW_STEP = 1;
const BPM_SHIFT_ARROW_STEP = 10;

interface TrayProps {
    children: ReactNode;
    className?: string;
}

/** A dark, recessed tray that groups related controls. */
const Tray = ({ children, className }: TrayProps) => (
    <div
        className={cn(
            "flex items-center gap-0.5 rounded-lg bg-display/80 p-0.5 shadow-[inset_0_1px_2px_oklch(0_0_0/0.45)] ring-1 ring-white/6",
            className
        )}
    >
        {children}
    </div>
);

interface DisplayCellProps {
    label: string;
    className?: string;
    children: ReactNode;
}

const DisplayCell = ({ label, className, children }: DisplayCellProps) => (
    <div
        className={cn(
            "flex flex-col items-center justify-center gap-1 border-l border-white/6 px-4 first:border-l-0",
            className
        )}
    >
        <div className="font-mono text-[19px] leading-none font-medium tracking-tight text-foreground">
            {children}
        </div>
        <span className="text-[9px] leading-none font-semibold tracking-[0.16em] text-faint-foreground uppercase">
            {label}
        </span>
    </div>
);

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
        <input
            type="text"
            inputMode="numeric"
            maxLength={3}
            aria-label="Tempo in beats per minute"
            title={`Type a tempo from ${MIN_BPM} to ${MAX_BPM}, or use the up and down arrows`}
            className="-mx-1 w-12 rounded-lg bg-transparent px-1 text-center text-primary outline-none hover:bg-white/5 focus:bg-primary/12 focus:ring-1 focus:ring-primary/50"
            value={draft ?? bpm}
            onChange={handleChange}
            onFocus={(event) => event.target.select()}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
        />
    );
};

/** The song position and tempo, styled like a hardware display. */
const PositionDisplay = () => {
    const position = usePlayhead();
    const { bpm } = useDaw();

    return (
        <div className="flex h-11 items-stretch rounded-lg bg-display py-1 shadow-[inset_0_1px_3px_oklch(0_0_0/0.6)] ring-1 ring-white/6">
            <DisplayCell label="Bar" className="w-22">
                {formatBarsBeats(position, bpm)}
            </DisplayCell>
            <DisplayCell label="Time" className="w-30">
                {formatClock(position)}
            </DisplayCell>
            <DisplayCell label="Tempo">
                <BpmField />
            </DisplayCell>
            <DisplayCell label="Signature">
                <span className="text-muted-foreground">{BEATS_PER_BAR}/4</span>
            </DisplayCell>
        </div>
    );
};

const Transport = () => {
    const { status, transportState, play, pause, stop, reset } = useDaw();
    const isReady = status === "ready";
    const isPlaying = transportState === "playing";

    return (
        <Tray>
            <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Reset"
                title="Stop and go back to the beginning"
                disabled={!isReady}
                onClick={reset}
            >
                <SkipBack className="fill-current" />
            </Button>
            <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Stop"
                title="Stop and return to where playback started"
                disabled={transportState === "stopped"}
                onClick={stop}
            >
                <Square className="size-3.5 fill-current" />
            </Button>
            <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Play"
                title="Play (Space)"
                disabled={!isReady}
                className={cn(
                    isPlaying &&
                        "bg-play/16 text-play hover:bg-play/22 hover:text-play"
                )}
                onClick={play}
            >
                <Play className="fill-current" />
            </Button>
            <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Pause"
                title="Pause (Space)"
                disabled={!isPlaying}
                className={cn(
                    transportState === "paused" &&
                        "bg-primary/16 text-primary disabled:opacity-100"
                )}
                onClick={pause}
            >
                <Pause className="fill-current" />
            </Button>
        </Tray>
    );
};

const PanelToggles = () => {
    const { isMixerOpen, toggleMixer, isEffectsPanelOpen, toggleEffectsPanel } =
        useDaw();

    return (
        <Tray>
            <Button
                size="icon-sm"
                variant="toggle"
                className="size-7"
                aria-label="Mixer"
                aria-pressed={isMixerOpen}
                title={isMixerOpen ? "Hide the mixer" : "Show the mixer"}
                onClick={toggleMixer}
            >
                <SlidersVertical />
            </Button>
            <Button
                size="icon-sm"
                variant="toggle"
                className="size-7"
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
        </Tray>
    );
};

/**
 * A menu trigger styled as a segment of a `Tray`, like the Bounce dialog's
 * segmented controls: quiet at rest, raised while its menu is open.
 */
const MENU_TRIGGER_CLASS =
    "group/menu-trigger flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none select-none hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground aria-expanded:shadow-[0_1px_2px_oklch(0_0_0/0.4),inset_0_1px_0_oklch(1_0_0/0.06)]";

const FileMenu = () => {
    const {
        status,
        saveProject,
        saveProjectAs,
        openProject,
        isBouncing,
        setBounceDialogOpen,
    } = useDaw();
    const isReady = status === "ready";

    return (
        <DropdownMenu>
            <DropdownMenuTrigger className={MENU_TRIGGER_CLASS}>
                File
            </DropdownMenuTrigger>

            <DropdownMenuContent className="w-52">
                <DropdownMenuItem disabled={!isReady} onClick={openProject}>
                    Open…
                    <DropdownMenuShortcut>⌘O</DropdownMenuShortcut>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem disabled={!isReady} onClick={saveProject}>
                    Save
                    <DropdownMenuShortcut>⌘S</DropdownMenuShortcut>
                </DropdownMenuItem>

                <DropdownMenuItem disabled={!isReady} onClick={saveProjectAs}>
                    Save As…
                    <DropdownMenuShortcut>⇧⌘S</DropdownMenuShortcut>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                    disabled={!isReady || isBouncing}
                    onClick={() => setBounceDialogOpen(true)}
                >
                    Bounce…
                    <DropdownMenuShortcut>⌘B</DropdownMenuShortcut>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

/** Duplicates the panel toggles, as a Logic-style View menu. */
/** Region and track editing, with the same shortcuts as the keyboard. */
const EditMenu = () => {
    const {
        selectedTrackId,
        selectedRegionId,
        hasCopiedRegion,
        copySelectedRegion,
        pasteAtPlayhead,
        deleteSelection,
        splitSelectedRegion,
    } = useDaw();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger className={MENU_TRIGGER_CLASS}>
                Edit
            </DropdownMenuTrigger>

            <DropdownMenuContent className="w-56">
                <DropdownMenuItem
                    disabled={!selectedRegionId}
                    onClick={copySelectedRegion}
                >
                    Copy
                    <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem
                    disabled={!hasCopiedRegion || !selectedTrackId}
                    onClick={pasteAtPlayhead}
                >
                    Paste
                    <DropdownMenuShortcut>⌘V</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem
                    disabled={!selectedTrackId}
                    onClick={deleteSelection}
                >
                    Delete
                    <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                    disabled={!selectedRegionId}
                    onClick={splitSelectedRegion}
                >
                    Split at Playhead
                    <DropdownMenuShortcut>⌘X</DropdownMenuShortcut>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

const ViewMenu = () => {
    const { isMixerOpen, toggleMixer, isEffectsPanelOpen, toggleEffectsPanel } =
        useDaw();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger className={MENU_TRIGGER_CLASS}>
                View
            </DropdownMenuTrigger>

            <DropdownMenuContent className="w-52">
                <DropdownMenuCheckboxItem
                    checked={isMixerOpen}
                    onCheckedChange={toggleMixer}
                    closeOnClick
                >
                    <SlidersVertical />
                    Mixer
                </DropdownMenuCheckboxItem>

                <DropdownMenuCheckboxItem
                    checked={isEffectsPanelOpen}
                    onCheckedChange={toggleEffectsPanel}
                    closeOnClick
                >
                    <Blocks />
                    Effects Panel
                </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

const ProjectTitle = () => {
    const { projectName, hasUnsavedChanges } = useDaw();

    return (
        <div
            className="ml-2 flex max-w-44 min-w-0 items-center gap-1.5"
            title={hasUnsavedChanges ? "Unsaved changes" : "Saved"}
        >
            <span className="truncate text-[13px] font-medium text-foreground/90">
                {projectName}
            </span>
            {hasUnsavedChanges && (
                <span className="size-1.5 shrink-0 rounded-full bg-primary shadow-[0_0_6px_var(--primary)]" />
            )}
        </div>
    );
};

const StatusArea = () => {
    const { status, notice, isBouncing } = useDaw();
    const statusMessage = isBouncing ? "Bouncing…" : statusMessages[status];

    if (notice) {
        return (
            <div
                role="status"
                className="flex max-w-full min-w-0 items-center gap-1.5 rounded-full bg-destructive/12 py-1 pr-3 pl-2 text-[12px] text-destructive ring-1 ring-destructive/25"
            >
                <CircleAlert className="size-3.5 shrink-0" />
                <span className="truncate">{notice}</span>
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
            {status !== "error" && (
                <LoaderCircle className="size-3.5 animate-spin text-primary" />
            )}
            {statusMessage}
        </div>
    );
};

/** The control bar: project and view controls, transport and display. */
export const TopPanel = () => {
    const { isMetronomeOn, toggleMetronome } = useDaw();

    return (
        <header className="grid h-16 w-full shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b bg-surface px-3 shadow-[0_1px_0_oklch(0_0_0/0.35)]">
            <div className="flex min-w-0 items-center gap-2">
                {/* <BrandMark className="size-7" /> */}
                <Tray>
                    <FileMenu />
                    <EditMenu />
                    <ViewMenu />
                </Tray>
                <PanelToggles />
                <ProjectTitle />
            </div>

            <div className="flex items-center gap-3">
                <Transport />
                <PositionDisplay />
                <Tray>
                    <Button
                        size="icon-sm"
                        variant="toggle"
                        aria-label="Metronome"
                        aria-pressed={isMetronomeOn}
                        title="Metronome (K)"
                        onClick={toggleMetronome}
                    >
                        <Metronome />
                    </Button>
                </Tray>
            </div>

            <div className="flex min-w-0 justify-end">
                <StatusArea />
            </div>

            <BounceDialog />
        </header>
    );
};
