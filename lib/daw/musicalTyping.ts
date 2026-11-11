/**
 * Logic's Musical Typing: the home row plays white keys and the row above it
 * the black keys between them, from C up to the E above the next C. Keys are
 * matched by position (`KeyboardEvent.code`), so other layouts play the same.
 */
export const MUSICAL_TYPING_KEYS = [
    { code: "KeyA", label: "A", offset: 0 },
    { code: "KeyW", label: "W", offset: 1 },
    { code: "KeyS", label: "S", offset: 2 },
    { code: "KeyE", label: "E", offset: 3 },
    { code: "KeyD", label: "D", offset: 4 },
    { code: "KeyF", label: "F", offset: 5 },
    { code: "KeyT", label: "T", offset: 6 },
    { code: "KeyG", label: "G", offset: 7 },
    { code: "KeyY", label: "Y", offset: 8 },
    { code: "KeyH", label: "H", offset: 9 },
    { code: "KeyU", label: "U", offset: 10 },
    { code: "KeyJ", label: "J", offset: 11 },
    { code: "KeyK", label: "K", offset: 12 },
    { code: "KeyO", label: "O", offset: 13 },
    { code: "KeyL", label: "L", offset: 14 },
    { code: "KeyP", label: "P", offset: 15 },
    { code: "Semicolon", label: ";", offset: 16 },
];

export const OCTAVE_DOWN_CODE = "KeyZ";
export const OCTAVE_UP_CODE = "KeyX";

/** The octave of the lowest key, so its C is C-1 to C7. */
export const MIN_KEYBOARD_OCTAVE = -1;
export const MAX_KEYBOARD_OCTAVE = 7;
/** Middle C's octave, where the keyboard starts. */
export const DEFAULT_KEYBOARD_OCTAVE = 4;

/** The MIDI note of an octave's C: C4 is 60. */
export const getOctaveC = (octave: number) => (octave + 1) * 12;

export const clampKeyboardOctave = (octave: number) =>
    Math.min(Math.max(octave, MIN_KEYBOARD_OCTAVE), MAX_KEYBOARD_OCTAVE);
