import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { KEYBOARD_WINDOW_ID } from "@/lib/constants";
import { formatPitch } from "@/lib/daw/format";
import { DEFAULT_VELOCITY, HIGHEST_PITCH } from "@/lib/daw/midi";
import {
    clampKeyboardOctave,
    DEFAULT_KEYBOARD_OCTAVE,
    getOctaveC,
    MAX_KEYBOARD_OCTAVE,
    MIN_KEYBOARD_OCTAVE,
    MUSICAL_TYPING_KEYS,
    OCTAVE_DOWN_CODE,
    OCTAVE_UP_CODE,
} from "@/lib/daw/musicalTyping";
import { isTextEntry } from "@/lib/utils";
import { Keyboard, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { DeviceTitleBar } from "../EffectView/DeviceTitleBar";
import { FloatingWindow } from "../EffectWindows/FloatingWindow";
import { WindowCloseButton } from "../EffectWindows/WindowCloseButton";
import { OnScreenKeys } from "./OnScreenKeys";

/**
 * Just the keys the computer keyboard plays, from C to the E above the next
 * C, so every key shown can be typed and every typing key has one.
 */
const SHOWN_SPAN = Math.max(...MUSICAL_TYPING_KEYS.map(({ offset }) => offset));
/** The window's size, to open it centred near the bottom of the screen. */
const WINDOW_WIDTH = 470;
const WINDOW_HEIGHT = 250;
const BOTTOM_MARGIN = 48;
const POINTER_SOURCE = "pointer";

const KEYS_BY_CODE = new Map(MUSICAL_TYPING_KEYS.map((key) => [key.code, key]));

const getInitialPosition = () => ({
    x: Math.max((window.innerWidth - WINDOW_WIDTH) / 2, 0),
    y: Math.max(window.innerHeight - WINDOW_HEIGHT - BOTTOM_MARGIN, 0),
});

interface HeldNote {
    trackId: string;
    pitch: number;
}

interface OctaveControlProps {
    octave: number;
    onChange: (octave: number) => void;
}

const OctaveControl = ({ octave, onChange }: OctaveControlProps) => (
    <div
        className="flex items-center gap-0.5"
        // Keeps the title bar from starting a drag.
        onPointerDown={(event) => event.stopPropagation()}
    >
        <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Octave down"
            title="Octave down (Z)"
            disabled={octave <= MIN_KEYBOARD_OCTAVE}
            onClick={() => onChange(octave - 1)}
        >
            <Minus />
        </Button>
        <span
            className="w-7 text-center font-mono text-[11px] text-muted-foreground"
            title="The lowest key shown"
        >
            {formatPitch(getOctaveC(octave))}
        </span>
        <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Octave up"
            title="Octave up (X)"
            disabled={octave >= MAX_KEYBOARD_OCTAVE}
            onClick={() => onChange(octave + 1)}
        >
            <Plus />
        </Button>
    </div>
);

interface KeyboardWindowProps {
    stackIndex: number;
}

/**
 * A floating keyboard that plays the main selected instrument track live, by
 * clicking its keys or typing, as Logic's Musical Typing does. While it's
 * open, its letter keys play notes rather than the app's shortcuts.
 */
export const KeyboardWindow = ({ stackIndex }: KeyboardWindowProps) => {
    const { tracks, selectedTrackId, startNote, stopNote } = useDaw();
    const [octave, setOctave] = useState(DEFAULT_KEYBOARD_OCTAVE);
    const [pressed, setPressed] = useState<Set<number>>(new Set());
    /** What each key or the pointer is holding, so its release stops it. */
    const held = useRef(new Map<string, HeldNote>());

    const selected = tracks.find(({ id }) => id === selectedTrackId);
    const track = selected?.kind === "instrument" ? selected : null;
    const trackId = track?.id ?? null;
    const lowest = getOctaveC(octave);

    const showPressed = useCallback(
        () =>
            setPressed(
                new Set([...held.current.values()].map(({ pitch }) => pitch))
            ),
        []
    );

    const release = useCallback(
        (source: string) => {
            const note = held.current.get(source);

            if (!note) {
                return;
            }

            held.current.delete(source);
            stopNote(note.trackId, note.pitch);
            showPressed();
        },
        [stopNote, showPressed]
    );

    const press = useCallback(
        (source: string, pitch: number) => {
            if (!trackId || pitch > HIGHEST_PITCH) {
                return;
            }

            release(source);
            held.current.set(source, { trackId, pitch });
            startNote(trackId, pitch, DEFAULT_VELOCITY);
            showPressed();
        },
        [trackId, release, startNote, showPressed]
    );

    // Notes held for a track stop when another is selected or the window
    // closes, or they would ring on with no key left to release them.
    useEffect(
        () => () => {
            [...held.current.keys()].forEach(release);
        },
        [trackId, release]
    );

    // Listens before the app's shortcuts, so S plays a note instead of
    // soloing, and stops those keys from reaching them.
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (
                event.metaKey ||
                event.ctrlKey ||
                event.altKey ||
                isTextEntry(event.target)
            ) {
                return;
            }

            const octaveStep =
                event.code === OCTAVE_DOWN_CODE
                    ? -1
                    : event.code === OCTAVE_UP_CODE
                      ? 1
                      : 0;
            const key = KEYS_BY_CODE.get(event.code);

            if (!octaveStep && !key) {
                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();

            if (event.repeat) {
                return;
            }

            if (octaveStep) {
                setOctave((current) =>
                    clampKeyboardOctave(current + octaveStep)
                );
            } else if (key) {
                press(event.code, lowest + key.offset);
            }
        };

        const handleKeyUp = (event: KeyboardEvent) => {
            if (held.current.has(event.code)) {
                event.stopImmediatePropagation();
                release(event.code);
            }
        };

        // A key let go in another window never sends its keyup here.
        const releaseAll = () => [...held.current.keys()].forEach(release);

        window.addEventListener("keydown", handleKeyDown, true);
        window.addEventListener("keyup", handleKeyUp, true);
        window.addEventListener("blur", releaseAll);

        return () => {
            window.removeEventListener("keydown", handleKeyDown, true);
            window.removeEventListener("keyup", handleKeyUp, true);
            window.removeEventListener("blur", releaseAll);
        };
    }, [lowest, press, release]);

    const labels = new Map(
        MUSICAL_TYPING_KEYS.map(({ label, offset }) => [lowest + offset, label])
    );

    return (
        <FloatingWindow
            windowId={KEYBOARD_WINDOW_ID}
            label="Keyboard"
            stackIndex={stackIndex}
            getInitialPosition={getInitialPosition}
            titleBar={
                <DeviceTitleBar
                    title={track ? `Keyboard · ${track.name}` : "Keyboard"}
                    leading={
                        <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
                            <Keyboard className="size-3.5" />
                        </span>
                    }
                >
                    <OctaveControl
                        octave={octave}
                        onChange={(next) =>
                            setOctave(clampKeyboardOctave(next))
                        }
                    />
                    <WindowCloseButton
                        windowId={KEYBOARD_WINDOW_ID}
                        name="Keyboard"
                    />
                </DeviceTitleBar>
            }
        >
            <div className="flex flex-col gap-2 p-3">
                <OnScreenKeys
                    lowest={lowest}
                    span={SHOWN_SPAN}
                    labels={labels}
                    pressed={pressed}
                    color={track?.color}
                    isDisabled={!track}
                    onPress={(pitch) => press(POINTER_SOURCE, pitch)}
                    onSlide={(pitch) => press(POINTER_SOURCE, pitch)}
                    onRelease={() => release(POINTER_SOURCE)}
                />

                <p className="text-center text-[11px] text-faint-foreground">
                    {track
                        ? "Play with the labelled keys · Z and X change the octave"
                        : "Select an instrument track to play it"}
                </p>
            </div>
        </FloatingWindow>
    );
};
