import { Tray } from "@/components/Tray";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useDaw } from "@/hooks/useDaw";
import { formatCount } from "@/lib/daw/format";
import { cn } from "@/lib/utils";
import { AudioLines, type LucideIcon, Minus, Piano, Plus } from "lucide-react";
import { FormEvent, KeyboardEvent, RefObject, useRef, useState } from "react";

/** How many tracks of each kind the dialog starts on. */
const DEFAULT_TRACK_COUNT = 1;
/** The most of each kind a new project can start with. More can be added. */
const MAX_TRACK_COUNT = 32;

const clampCount = (count: number) =>
    Math.min(Math.max(count, 0), MAX_TRACK_COUNT);

interface CountStepperProps {
    label: string;
    value: number;
    onChange: (value: number) => void;
}

/** A number to type, or to step with its buttons or the arrow keys. */
const CountStepper = ({ label, value, onChange }: CountStepperProps) => {
    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];

        if (step) {
            event.preventDefault();
            onChange(clampCount(value + step));
        }
    };

    return (
        <Tray className="w-full">
            <Button
                type="button"
                size="icon-sm"
                variant="toggle"
                aria-label={`Fewer: ${label}`}
                disabled={value <= 0}
                onClick={() => onChange(clampCount(value - 1))}
            >
                <Minus />
            </Button>
            <input
                type="text"
                inputMode="numeric"
                aria-label={label}
                className="h-7 min-w-0 flex-1 rounded-md bg-transparent text-center font-mono text-[13px] outline-none hover:bg-white/5 focus:bg-white/8"
                value={value}
                // Only the last two digits typed count, so typing over a
                // value replaces it instead of appending to it.
                onChange={(event) =>
                    onChange(
                        clampCount(
                            Number(
                                event.target.value.replace(/\D/g, "").slice(-2)
                            )
                        )
                    )
                }
                onFocus={(event) => event.target.select()}
                onKeyDown={handleKeyDown}
            />
            <Button
                type="button"
                size="icon-sm"
                variant="toggle"
                aria-label={`More: ${label}`}
                disabled={value >= MAX_TRACK_COUNT}
                onClick={() => onChange(clampCount(value + 1))}
            >
                <Plus />
            </Button>
        </Tray>
    );
};

interface TrackKindOptionProps {
    icon: LucideIcon;
    name: string;
    description: string;
    count: number;
    onCountChange: (count: number) => void;
}

/** One kind of track, and under it how many the project starts with. */
const TrackKindOption = ({
    icon: Icon,
    name,
    description,
    count,
    onCountChange,
}: TrackKindOptionProps) => (
    <div className="flex flex-col gap-3 rounded-lg bg-white/3 p-3 ring-1 ring-white/8 ring-inset">
        <div
            className={cn(
                "flex items-start gap-2.5 transition-opacity",
                count === 0 && "opacity-45"
            )}
        >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-white/7 text-foreground/90 ring-1 ring-white/8 ring-inset">
                <Icon className="size-4" />
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[13px] font-medium">{name}</span>
                <span className="text-[12px] leading-snug text-muted-foreground">
                    {description}
                </span>
            </div>
        </div>

        <CountStepper
            label={`Number of ${name.toLowerCase()}s`}
            value={count}
            onChange={onCountChange}
        />
    </div>
);

interface NewProjectFormProps {
    createRef: RefObject<HTMLButtonElement | null>;
}

/**
 * Its counts start over each time, as the dialog only renders it while open.
 * Enter creates, from the focused Create button and from either count.
 */
const NewProjectForm = ({ createRef }: NewProjectFormProps) => {
    const { createNewProject, canReturnToStart, returnToStart } = useDaw();
    const [audioTracks, setAudioTracks] = useState(DEFAULT_TRACK_COUNT);
    const [instrumentTracks, setInstrumentTracks] =
        useState(DEFAULT_TRACK_COUNT);

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        createNewProject(audioTracks, instrumentTracks);
    };

    return (
        <form onSubmit={handleSubmit} className="contents">
            <DialogHeader className="px-5 pt-5">
                <DialogTitle>New Project</DialogTitle>
                <DialogDescription>
                    Choose the tracks to start with. You can add more at any
                    time.
                </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-2 gap-3 px-5">
                <TrackKindOption
                    icon={AudioLines}
                    name="Audio Track"
                    description="Plays audio files and library sounds."
                    count={audioTracks}
                    onCountChange={setAudioTracks}
                />
                <TrackKindOption
                    icon={Piano}
                    name="Instrument Track"
                    description="Plays notes on a built-in instrument."
                    count={instrumentTracks}
                    onCountChange={setInstrumentTracks}
                />
            </div>

            <div className="flex items-center gap-3 border-t bg-black/15 px-5 py-3.5">
                {/* Only at startup: after File → New there's no way back. */}
                {canReturnToStart && (
                    <Button
                        type="button"
                        variant="ghost"
                        className="mr-auto -ml-2"
                        onClick={returnToStart}
                    >
                        Back
                    </Button>
                )}
                <span
                    className={cn(
                        "font-mono text-[11px] text-muted-foreground",
                        !canReturnToStart && "mr-auto"
                    )}
                >
                    {formatCount(audioTracks + instrumentTracks, "track")}
                </span>
                <Button ref={createRef} type="submit" className="px-3.5">
                    Create
                </Button>
            </div>
        </form>
    );
};

/**
 * Asks which tracks a new project starts with, whenever one starts: File →
 * New, and Create New Project in the start dialog, which Back returns to. It
 * can't be dismissed, as there is no project to go back to: without an
 * `onOpenChange`, Escape and clicks outside ask to close but the open state
 * never changes.
 */
export const NewProjectDialog = () => {
    const { isNewProjectDialogOpen } = useDaw();
    const createRef = useRef<HTMLButtonElement>(null);

    return (
        <Dialog open={isNewProjectDialogOpen} disablePointerDismissal>
            <DialogContent
                initialFocus={createRef}
                showCloseButton={false}
                className="gap-5 overflow-hidden p-0 sm:max-w-116"
            >
                <NewProjectForm createRef={createRef} />
            </DialogContent>
        </Dialog>
    );
};
