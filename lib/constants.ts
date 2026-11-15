/**
 * Constants shared across the app: product limits decided with the user, and
 * sizes that several files must agree on. Constants only one file needs stay
 * in that file.
 */

// Tempo and grid

/** The tempo new songs start on. */
export const DEFAULT_BPM = 120;
export const MIN_BPM = 30;
export const MAX_BPM = 300;

/** A bar holds from one beat to this many. */
export const MAX_SIGNATURE_BEATS = 16;
/** The notes a beat can be: a half, a quarter, an eighth or a sixteenth. */
export const SIGNATURE_UNITS = [2, 4, 8, 16];

// Timeline

export const MIN_TIMELINE_BARS = 32;
export const TIMELINE_PADDING_BARS = 8;

/**
 * The timeline's default zoom. It doesn't change with the tempo, so audio keeps
 * its size when the grid does. Pinching zooms between the limits.
 */
export const DEFAULT_PIXELS_PER_SECOND = 48;
export const MIN_PIXELS_PER_SECOND = 4;
export const MAX_PIXELS_PER_SECOND = 480;

export const MIN_LOOP_SECONDS = 0.25;

// Volume and pan

/** The bottom of the fader range is treated as silence. */
export const MIN_VOLUME_DB = -60;
export const MAX_VOLUME_DB = 6;

export const MIN_PAN = -1;
export const MAX_PAN = 1;

// Tracks

export const MASTER_TRACK_ID = "master";
export const DEFAULT_TRACK_VOLUME_DB = 0;
export const DEFAULT_MASTER_VOLUME_DB = 0;

const BLUE = { name: "Blue", value: "#87c3ff" };

/**
 * The track palette, which the track menu offers by name, in order around the
 * colour wheel. They are the syntax colours of Cursor's dark theme: soft and
 * close in lightness, so no track shouts over another on the neutral canvas,
 * and dark text reads on every one.
 */
export const TRACK_COLORS = [
    { name: "Red", value: "#ee8f8b" },
    { name: "Orange", value: "#efb080" },
    { name: "Yellow", value: "#ebc88d" },
    { name: "Green", value: "#a8cc7c" },
    { name: "Teal", value: "#83d6c5" },
    BLUE,
    { name: "Purple", value: "#aaa0fa" },
    { name: "Pink", value: "#e394dc" },
];

/** Every new track starts blue. A duplicate keeps its original's colour. */
export const NEW_TRACK_COLOR = BLUE.value;

/** The master has no colour of its own. */
export const MASTER_TRACK_COLOR = "#a3a3a3";

// Regions

/** Fades each region's edges, so a cut mid-waveform doesn't click. */
export const REGION_FADE_SECONDS = 0.005;
/** Keeps a trimmed region wide enough to grab. */
export const MIN_REGION_DURATION = 0.25;
/**
 * A split can cut anywhere, so pieces line up with the grid exactly, as long
 * as each piece has room for its fade in and fade out.
 */
export const MIN_SPLIT_DURATION = REGION_FADE_SECONDS * 2;
/**
 * How far Option-dragging an edge can squash or prolong a region: from twice
 * as fast to half as fast. Beyond that, stretching starts to sound smeared.
 */
export const MIN_STRETCH = 0.5;
export const MAX_STRETCH = 2;

/**
 * How finely the outline is traced. Enough for crisp detail up to 2.5 times the
 * default zoom; past that it stretches smoothly.
 */
export const WAVEFORM_COLUMNS_PER_SECOND = 120;

// Scheduling

/**
 * How far ahead loop repeats and metronome clicks are queued, so each one
 * starts sample-accurately.
 */
export const QUEUE_AHEAD_SECONDS = 0.15;

// Projects and bouncing

export const PROJECT_EXTENSION = ".daw";
export const DEFAULT_PROJECT_NAME = "Untitled";

export const BOUNCE_SAMPLE_RATES = [44100, 48000, 96000];
export const WAV_BIT_DEPTHS = [16, 24, 32] as const;
export const MP3_BITRATES = [128, 192, 256, 320] as const;
/** MP3 has no rate above this, so faster bounces can't be MP3s. */
export const MAX_MP3_SAMPLE_RATE = 48000;

/**
 * How much is rendered past the last region, to catch effect tails. It covers
 * the longest reverb, and the silence after the real tail is trimmed off.
 */
export const MAX_TAIL_SECONDS = 20;
/** The peak a normalised bounce reaches, leaving room for MP3 encoding. */
export const NORMALIZE_PEAK_DB = -1;

// Layout, in pixels. Each matches a Tailwind class on the element it sizes.

/** The sidebar's w-68. The timeline needs it to know how much is hidden. */
export const SIDEBAR_WIDTH = 272;
/** A track's height, in the sidebar and in the timeline: h-20. */
export const TRACK_HEIGHT = 80;

/** The mixer's and the effects panel's height, so switching keeps the layout. */
export const BOTTOM_PANEL_HEIGHT = 416;
/** The effect title bar's h-8. */
export const EFFECT_TITLE_HEIGHT = 32;
/**
 * Every effect is this tall, in a window or in the effects panel, so effects
 * line up side by side. It fills the effects panel: the panel less its top
 * border, the list's p-2 and the effect's own border and title bar. A taller
 * editor would be cut off.
 */
export const EFFECT_BODY_HEIGHT =
    BOTTOM_PANEL_HEIGHT - 1 - 16 - 2 - EFFECT_TITLE_HEIGHT;

/** A note row's height in the piano roll, the keys' and the grid's: h-3.5. */
export const PIANO_ROLL_ROW_HEIGHT = 14;
/** The piano roll's keyboard, the w-14 column left of the notes. */
export const PIANO_ROLL_KEYS_WIDTH = 56;

/** The keyboard window's place in the floating windows' stack. */
export const KEYBOARD_WINDOW_ID = "keyboard";

// Gestures

/** How far the pointer must travel before a press counts as a drag. */
export const DRAG_THRESHOLD = 4;
/** How much slower a knob turns with Shift held. */
export const FINE_DRAG_FACTOR = 0.2;
