import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuShortcut,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Slider } from "@/components/ui/slider";
import { useDaw } from "@/hooks/useDaw";
import { formatPan, MAX_VOLUME_DB, MIN_VOLUME_DB } from "@/lib/daw/timeline";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { CopyPlus, Ellipsis, LoaderCircle, Trash2, Upload } from "lucide-react";
import {
    ChangeEvent,
    FocusEvent,
    KeyboardEvent,
    PointerEvent,
    useRef,
    useState,
} from "react";

interface TrackControlProps {
    track: Track;
}

/** The track's ⋯ menu: importing audio, duplicating and deleting. */
export const TrackMenu = ({ track }: TrackControlProps) => {
    const { importAudio, duplicateTrack, requestTrackRemoval } = useDaw();
    // Outside the menu, so it still exists after the menu closes.
    const inputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];

        // Without this, picking the same file again would not fire a change.
        event.target.value = "";

        if (file) {
            importAudio(track.id, file);
        }
    };

    if (track.isMaster) {
        return null;
    }

    return (
        <>
            <input
                ref={inputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handleFileChange}
            />
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={
                        <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`${track.name} options`}
                            title="Track options"
                        />
                    }
                >
                    {track.isImporting ? (
                        <LoaderCircle className="animate-spin" />
                    ) : (
                        <Ellipsis />
                    )}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                        disabled={track.isImporting}
                        onClick={() => inputRef.current?.click()}
                    >
                        <Upload />
                        Import Audio File…
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => duplicateTrack(track.id)}>
                        <CopyPlus />
                        Duplicate Track
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onClick={() => requestTrackRemoval(track.id)}
                    >
                        <Trash2 />
                        Delete Track
                        <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </>
    );
};

const MAX_TRACK_NAME_LENGTH = 64;

interface TrackNameProps extends TrackControlProps {
    /** Applied to both the text and the input, so editing looks the same. */
    className?: string;
}

/** The track's name, which turns into an input when double-clicked. */
export const TrackName = ({ track, className }: TrackNameProps) => {
    const { renameTrack } = useDaw();
    const [isEditing, setIsEditing] = useState(false);

    // The master's name is fixed, like Logic's Stereo Out.
    if (track.isMaster) {
        return <span className={className}>{track.name}</span>;
    }

    const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
        renameTrack(track.id, event.target.value);
        setIsEditing(false);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.currentTarget.blur();
        } else if (event.key === "Escape") {
            // Blurring saves what the input holds, so put the name back.
            event.currentTarget.value = track.name;
            event.currentTarget.blur();
        }
    };

    if (isEditing) {
        return (
            <input
                autoFocus
                aria-label={`Name of ${track.name}`}
                defaultValue={track.name}
                maxLength={MAX_TRACK_NAME_LENGTH}
                // Sized to its text like the label it replaces, where supported.
                className={cn(
                    "field-sizing-content max-w-full min-w-0 bg-transparent p-0 outline-none",
                    className
                )}
                onFocus={(event) => event.target.select()}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
            />
        );
    }

    return (
        <button
            type="button"
            // The sidebar lets a drag start here, unlike on other buttons.
            data-track-name
            title="Double-click to rename"
            className={cn("text-left", className)}
            // A single click only selects the track, like the rest of the row.
            onDoubleClick={() => setIsEditing(true)}
            onClick={(event) => {
                // Enter or Space on the focused name, which has no double-click.
                if (event.detail === 0) {
                    setIsEditing(true);
                }
            }}
        >
            {track.name}
        </button>
    );
};

/** Pixels of vertical drag to go from the centre to one side. */
const PAN_DRAG_PIXELS = 60;
const PAN_FINE_DRAG_FACTOR = 0.2;
const PAN_KEYBOARD_STEP = 0.02;
/** How far the knob turns from the top for a hard pan, either way. */
const PAN_SWEEP_DEGREES = 135;
const PAN_KNOB_RADIUS = 7.5;

/** A point on a circle around the knob's centre, clockwise from the top. */
const getKnobPoint = (degrees: number, radius: number) => {
    const radians = (degrees * Math.PI) / 180;

    return [10 + radius * Math.sin(radians), 10 - radius * Math.cos(radians)];
};

const getArcPath = (fromDegrees: number, toDegrees: number) => {
    const [startX, startY] = getKnobPoint(fromDegrees, PAN_KNOB_RADIUS);
    const [endX, endY] = getKnobPoint(toDegrees, PAN_KNOB_RADIUS);
    const isLarge = Math.abs(toDegrees - fromDegrees) > 180 ? 1 : 0;
    const isClockwise = toDegrees > fromDegrees ? 1 : 0;

    return `M ${startX} ${startY} A ${PAN_KNOB_RADIUS} ${PAN_KNOB_RADIUS} 0 ${isLarge} ${isClockwise} ${endX} ${endY}`;
};

const roundPan = (pan: number) => Math.round(pan * 100) / 100;

interface PanKnobProps extends TrackControlProps {
    /** Sets the knob's size. The master gets an empty space this size. */
    className?: string;
}

/**
 * A bipolar knob: its arc grows from the top towards the side the track is
 * panned to. The master can't pan, so it keeps the space to stay aligned.
 */
export const PanKnob = ({ track, className }: PanKnobProps) => {
    const { setTrackPan } = useDaw();
    const drag = useRef({ y: 0, pan: 0 });

    if (track.isMaster) {
        return <span aria-hidden className={cn("shrink-0", className)} />;
    }

    const angle = track.pan * PAN_SWEEP_DEGREES;
    const [lineStartX, lineStartY] = getKnobPoint(angle, 2);
    const [lineEndX, lineEndY] = getKnobPoint(angle, 6);

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { y: event.clientY, pan: track.pan };
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        const speed = event.shiftKey ? PAN_FINE_DRAG_FACTOR : 1;
        const pan =
            drag.current.pan +
            ((drag.current.y - event.clientY) / PAN_DRAG_PIXELS) * speed;

        drag.current = {
            y: event.clientY,
            pan: Math.min(Math.max(pan, -1), 1),
        };
        setTrackPan(track.id, roundPan(drag.current.pan));
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const direction = {
            ArrowUp: 1,
            ArrowRight: 1,
            ArrowDown: -1,
            ArrowLeft: -1,
        }[event.key];

        if (direction) {
            event.preventDefault();
            setTrackPan(
                track.id,
                roundPan(track.pan + direction * PAN_KEYBOARD_STEP)
            );
        }
    };

    return (
        <div
            role="slider"
            tabIndex={0}
            aria-label={`${track.name} pan`}
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round(track.pan * 100)}
            aria-valuetext={formatPan(track.pan)}
            title={`Pan ${formatPan(track.pan)}. Drag up or down, Shift for fine control, double-click to centre.`}
            className={cn(
                "shrink-0 cursor-ns-resize touch-none rounded-full outline-none select-none",
                className
            )}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onDoubleClick={() => setTrackPan(track.id, 0)}
            onKeyDown={handleKeyDown}
        >
            <svg viewBox="0 0 20 20" className="size-full">
                <circle cx={10} cy={10} r={5.4} className="fill-muted" />
                <g fill="none" strokeWidth={2.2} strokeLinecap="round">
                    <path
                        d={getArcPath(-PAN_SWEEP_DEGREES, PAN_SWEEP_DEGREES)}
                        className="stroke-white/10"
                    />
                    {angle !== 0 && (
                        <path
                            d={getArcPath(0, angle)}
                            className="stroke-primary"
                        />
                    )}
                </g>
                <line
                    x1={lineStartX}
                    y1={lineStartY}
                    x2={lineEndX}
                    y2={lineEndY}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    className="stroke-foreground"
                />
            </svg>
        </div>
    );
};

interface StateKeyProps {
    label: string;
    letter: string;
    isOn: boolean;
    /** Classes for the lit state, in the state's own colour. */
    onClassName: string;
    onClick: () => void;
}

/** A small square key that lights up, like Logic's Mute and Solo. */
const StateKey = ({
    label,
    letter,
    isOn,
    onClassName,
    onClick,
}: StateKeyProps) => (
    <button
        type="button"
        aria-label={label}
        aria-pressed={isOn}
        title={label}
        className={cn(
            "flex size-5 items-center justify-center rounded-[4px] text-[10px] leading-none font-bold transition-colors outline-none",
            isOn
                ? cn(
                      "text-black/80 shadow-[inset_0_1px_0_oklch(1_0_0/0.35)]",
                      onClassName
                  )
                : "bg-white/[0.06] text-muted-foreground ring-1 ring-white/[0.07] hover:bg-white/10 hover:text-foreground"
        )}
        onClick={onClick}
    >
        {letter}
    </button>
);

export const MuteSoloButtons = ({ track }: TrackControlProps) => {
    const { toggleTrackMute, toggleTrackSolo } = useDaw();

    return (
        <div className="flex items-center gap-1">
            <StateKey
                label={`Mute ${track.name}`}
                letter="M"
                isOn={track.muted}
                onClassName="bg-mute"
                onClick={() => toggleTrackMute(track.id)}
            />
            {!track.isMaster && (
                <StateKey
                    label={`Solo ${track.name}`}
                    letter="S"
                    isOn={track.soloed}
                    onClassName="bg-solo"
                    onClick={() => toggleTrackSolo(track.id)}
                />
            )}
        </div>
    );
};

interface VolumeSliderProps extends TrackControlProps {
    orientation?: "horizontal" | "vertical";
}

export const VolumeSlider = ({
    track,
    orientation = "horizontal",
}: VolumeSliderProps) => {
    const { setTrackVolume } = useDaw();

    return (
        <Slider
            aria-label={`${track.name} volume`}
            orientation={orientation}
            min={MIN_VOLUME_DB}
            max={MAX_VOLUME_DB}
            step={0.5}
            value={[track.volume]}
            onValueChange={(value) => {
                setTrackVolume(
                    track.id,
                    Array.isArray(value) ? value[0] : (value as number)
                );
            }}
        />
    );
};
