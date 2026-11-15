import { MIN_VOLUME_DB } from "../constants";
import { getSecondsPerBarBeat, type TimeSignature } from "./timeline";

// Song position

export const formatBarsBeats = (
    seconds: number,
    bpm: number,
    signature: TimeSignature
) => {
    const totalBeats = Math.floor(
        seconds / getSecondsPerBarBeat(bpm, signature) + 1e-6
    );
    const bar = Math.floor(totalBeats / signature.beats) + 1;
    const beat = (totalBeats % signature.beats) + 1;

    return `${bar}.${beat}`;
};

export const formatClock = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainder = (seconds % 60).toFixed(2).padStart(5, "0");

    return `${String(minutes).padStart(2, "0")}:${remainder}`;
};

/** Minutes and whole seconds, such as 3:07. */
export const formatDuration = (seconds: number) => {
    const whole = Math.round(seconds);

    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

// Mixer

/** "C" when centred, otherwise the side and how far, out of 100. */
export const formatPan = (pan: number) => {
    const amount = Math.round(pan * 100);

    if (amount === 0) {
        return "C";
    }

    return amount < 0 ? `L${-amount}` : `R${amount}`;
};

export const formatVolume = (volume: number) => {
    if (volume <= MIN_VOLUME_DB) {
        return "-∞ dB";
    }

    return `${volume > 0 ? "+" : ""}${volume.toFixed(1)} dB`;
};

// Effect parameters

export const formatDecibels = (value: number) =>
    `${value > 0 ? "+" : ""}${value.toFixed(1)} dB`;

export const formatHertz = (value: number) =>
    value >= 1000
        ? `${(value / 1000).toFixed(1)} kHz`
        : `${Math.round(value)} Hz`;

export const formatMilliseconds = (seconds: number) =>
    `${(seconds * 1000).toFixed(seconds < 0.01 ? 1 : 0)} ms`;

export const formatRatio = (value: number) => `${value.toFixed(1)}:1`;

export const formatNumber = (value: number) => value.toFixed(2);

export const formatPercent = (value: number) => `${Math.round(value * 100)}%`;

export const formatSeconds = (seconds: number) =>
    seconds < 1 ? formatMilliseconds(seconds) : `${seconds.toFixed(2)} s`;

export const formatRate = (value: number) => `${value.toFixed(2)} Hz`;

export const formatDegrees = (value: number) => `${Math.round(value)}°`;

// Files and counts

export const formatMegabytes = (bytes: number) =>
    bytes < 1e6
        ? `${Math.max(bytes / 1e3, 1).toFixed(0)} KB`
        : `${(bytes / 1e6).toFixed(1)} MB`;

/** "1 region", "3 regions". */
export const formatCount = (count: number, noun: string) =>
    `${count} ${noun}${count === 1 ? "" : "s"}`;

// Regions

/** A stretched region's length against its original: "92.6%". */
export const formatStretch = (stretch: number) =>
    `${(stretch * 100).toFixed(1)}%`;

// Notes

const PITCH_NAMES = [
    "C",
    "C♯",
    "D",
    "D♯",
    "E",
    "F",
    "F♯",
    "G",
    "G♯",
    "A",
    "A♯",
    "B",
];

/** A MIDI note's name, with middle C (60) as "C4". */
export const formatPitch = (pitch: number) =>
    `${PITCH_NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;

/** A note length in beats as a fraction of a whole note: 0.25 is "1/16". */
export const formatNoteLength = (beats: number) => `1/${Math.round(4 / beats)}`;

// Library

/** "108 BPM · E minor · 4 bars", or whichever parts a sound has. */
export const formatSoundDetails = ({
    bpm,
    key,
    bars,
}: {
    bpm?: number;
    key?: string;
    bars?: number;
}) =>
    [bpm && `${bpm} BPM`, key, bars && formatCount(bars, "bar")]
        .filter(Boolean)
        .join(" · ");
