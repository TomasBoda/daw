import { formatPitch } from "@/lib/daw/format";
import { HIGHEST_PITCH, isBlackKey } from "@/lib/daw/midi";
import { cn } from "@/lib/utils";

/** A white key's width (w-11) and the black keys' (w-7), in pixels. */
const WHITE_KEY_WIDTH = 44;
const BLACK_KEY_WIDTH = 28;

interface OnScreenKeysProps {
    /** The lowest key shown, a C. */
    lowest: number;
    /** How many semitones it shows above it. */
    span: number;
    /** The computer key that plays each note, as its label. */
    labels: Map<number, string>;
    pressed: Set<number>;
    isDisabled: boolean;
    onPress: (pitch: number) => void;
    /** Pressing with the pointer, then dragging across keys, plays each in turn. */
    onSlide: (pitch: number) => void;
    onRelease: () => void;
}

/**
 * Piano keys to click or play, each labelled faintly with the computer key
 * that plays it, and lit in violet while held.
 */
export const OnScreenKeys = ({
    lowest,
    span,
    labels,
    pressed,
    isDisabled,
    onPress,
    onSlide,
    onRelease,
}: OnScreenKeysProps) => {
    const pitches = Array.from(
        { length: span + 1 },
        (_, index) => lowest + index
    );
    const whites = pitches.filter((pitch) => !isBlackKey(pitch));

    const keyProps = (pitch: number) => ({
        type: "button" as const,
        tabIndex: -1,
        "aria-label": formatPitch(pitch),
        "aria-pressed": pressed.has(pitch),
        disabled: isDisabled || pitch > HIGHEST_PITCH,
        onPointerDown: (event: { button: number }) => {
            if (event.button === 0) {
                onPress(pitch);
            }
        },
        onPointerEnter: (event: { buttons: number }) => {
            if (event.buttons === 1) {
                onSlide(pitch);
            }
        },
    });

    return (
        <div
            className={cn(
                "relative flex h-38 touch-none select-none",
                isDisabled && "opacity-40"
            )}
            onPointerUp={onRelease}
            onPointerLeave={onRelease}
        >
            {whites.map((pitch) => (
                <button
                    key={pitch}
                    {...keyProps(pitch)}
                    className={cn(
                        "flex w-11 flex-col items-center justify-end gap-1 rounded-b-[4px] border-x border-b border-black/40 pb-1.5 font-mono text-[10px] leading-none shadow-[inset_0_-3px_0_oklch(0_0_0/0.12)] transition-colors",
                        pressed.has(pitch)
                            ? "bg-[color-mix(in_oklch,var(--primary)_55%,white)]"
                            : "bg-[oklch(0.9_0.005_275)] hover:bg-[oklch(0.96_0.005_275)]"
                    )}
                >
                    {pitch % 12 === 0 && (
                        <span className="text-[9px] text-black/55">
                            {formatPitch(pitch)}
                        </span>
                    )}
                    <span className="text-black/35">{labels.get(pitch)}</span>
                </button>
            ))}

            {pitches.filter(isBlackKey).map((pitch) => {
                const whitesBelow = whites.filter(
                    (white) => white < pitch
                ).length;

                return (
                    <button
                        key={pitch}
                        {...keyProps(pitch)}
                        className={cn(
                            "absolute top-0 flex h-23 w-7 items-end justify-center rounded-b-[4px] pb-1.5 font-mono text-[10px] leading-none text-white/35 shadow-[inset_0_-3px_0_oklch(1_0_0/0.08),0_2px_3px_oklch(0_0_0/0.4)] transition-colors",
                            pressed.has(pitch)
                                ? "bg-primary"
                                : "bg-[oklch(0.2_0.01_275)] hover:bg-[oklch(0.3_0.02_275)]"
                        )}
                        style={{
                            left:
                                whitesBelow * WHITE_KEY_WIDTH -
                                BLACK_KEY_WIDTH / 2,
                        }}
                    >
                        {labels.get(pitch)}
                    </button>
                );
            })}
        </div>
    );
};
