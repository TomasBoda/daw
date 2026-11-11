import { PIANO_ROLL_ROW_HEIGHT } from "@/lib/constants";
import { formatPitch } from "@/lib/daw/format";
import { HIGHEST_PITCH, isBlackKey } from "@/lib/daw/midi";
import { cn } from "@/lib/utils";
import { useState } from "react";

const PITCHES = Array.from(
    { length: HIGHEST_PITCH + 1 },
    (_, index) => HIGHEST_PITCH - index
);

const WHITE_KEY = "bg-[oklch(0.86_0.005_275)]";
const WHITE_KEY_LIT = "bg-[oklch(0.95_0.005_275)]";

interface KeyHandlers {
    onPlay: (pitch: number) => void;
    onHover: (pitch: number | null) => void;
}

/** Plays a key on press and reports it as hovered, wherever it's drawn. */
const getKeyHandlers = (pitch: number, { onPlay, onHover }: KeyHandlers) => ({
    onPointerDown: () => onPlay(pitch),
    onPointerEnter: () => onHover(pitch),
    onPointerLeave: () => onHover(null),
});

interface PianoKeysProps {
    /** Plays a key's note, as pressing a key does. */
    onPlay: (pitch: number) => void;
}

/**
 * The keyboard down the piano roll's left edge, drawn like a real one: white
 * keys run the full width behind shorter black keys, and meet each other
 * halfway along a black key, or directly where two white keys touch (B and C,
 * E and F). So a white key spans its own row and half of the row of each
 * black key beside it, and all of it lights on hover and plays when pressed.
 */
export const PianoKeys = ({ onPlay }: PianoKeysProps) => {
    const [hovered, setHovered] = useState<number | null>(null);
    const handlers: KeyHandlers = { onPlay, onHover: setHovered };

    return (
        <div className="flex flex-col">
            {PITCHES.map((pitch) => {
                if (!isBlackKey(pitch)) {
                    return (
                        <button
                            key={pitch}
                            type="button"
                            tabIndex={-1}
                            aria-label={formatPitch(pitch)}
                            className={cn(
                                "flex shrink-0 items-center justify-end pr-1 font-mono text-[9px] leading-none text-black/70 transition-colors",
                                hovered === pitch ? WHITE_KEY_LIT : WHITE_KEY,
                                // Two white keys side by side meet at a line.
                                !isBlackKey(pitch - 1) &&
                                    "border-b border-black/25"
                            )}
                            style={{ height: PIANO_ROLL_ROW_HEIGHT }}
                            {...getKeyHandlers(pitch, handlers)}
                        >
                            {pitch % 12 === 0 && formatPitch(pitch)}
                        </button>
                    );
                }

                // A black key's row: the key itself, and beside it the ends of
                // the white keys above and below, meeting halfway.
                return (
                    <div
                        key={pitch}
                        // The white keys run on under the black key.
                        className={cn("relative shrink-0", WHITE_KEY)}
                        style={{ height: PIANO_ROLL_ROW_HEIGHT }}
                    >
                        {[pitch + 1, pitch - 1].map((white, index) => (
                            <div
                                key={white}
                                aria-hidden
                                className={cn(
                                    "absolute right-0 left-[60%] h-1/2 transition-colors",
                                    index === 0
                                        ? "top-0 border-b border-black/25"
                                        : "bottom-0",
                                    hovered === white
                                        ? WHITE_KEY_LIT
                                        : WHITE_KEY
                                )}
                                {...getKeyHandlers(white, handlers)}
                            />
                        ))}

                        <button
                            type="button"
                            tabIndex={-1}
                            aria-label={formatPitch(pitch)}
                            className={cn(
                                "absolute inset-y-px left-0 w-[60%] rounded-r-[2px] shadow-[inset_-1px_0_0_oklch(1_0_0/0.08)] transition-colors",
                                hovered === pitch
                                    ? "bg-[oklch(0.32_0.02_275)]"
                                    : "bg-[oklch(0.2_0.01_275)]"
                            )}
                            {...getKeyHandlers(pitch, handlers)}
                        />
                    </div>
                );
            })}
        </div>
    );
};
