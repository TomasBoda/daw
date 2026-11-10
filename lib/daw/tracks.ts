export interface Region {
    id: string;
    /** The decoded audio this region plays. Copies share the same audio. */
    audioId: string;
    name: string;
    /** Where the region begins on the timeline, in seconds. */
    startTime: number;
    /** Where the region begins inside its audio. Above 0 once trimmed. */
    audioOffset: number;
    /** The length currently kept, in seconds. */
    duration: number;
    /** The full length of the audio, which trimming can never go past. */
    audioDuration: number;
}

export type RegionRange = Pick<
    Region,
    "startTime" | "audioOffset" | "duration"
>;

export interface EffectInstance {
    id: string;
    /** Which effect this is. See `EFFECTS` in `effects/registry.ts`. */
    type: string;
    values: Record<string, number>;
    bypassed: boolean;
}

export interface Track {
    id: string;
    name: string;
    color: string;
    /** Never overlap each other. */
    regions: Region[];
    /** Applied in order, before the fader. */
    effects: EffectInstance[];
    /** Fader position in dB. */
    volume: number;
    /** From -1 (hard left) to 1 (hard right). The master's stays centred. */
    pan: number;
    muted: boolean;
    soloed: boolean;
    isImporting: boolean;
    /** Every track feeds the master, which never holds regions of its own. */
    isMaster: boolean;
}

export const MASTER_TRACK_ID = "master";

/**
 * Nocturne's track palette: one lightness and similar chroma, so no track
 * shouts over another on the dark canvas, in an order where neighbours differ.
 */
const TRACK_COLORS = [
    "oklch(0.76 0.13 75)",
    "oklch(0.74 0.11 210)",
    "oklch(0.74 0.14 150)",
    "oklch(0.7 0.14 300)",
    "oklch(0.7 0.15 25)",
    "oklch(0.7 0.12 255)",
    "oklch(0.76 0.12 180)",
    "oklch(0.72 0.14 345)",
];

let nextId = 1;

export const createId = (prefix: string) => `${prefix}-${nextId++}`;

const createTrack = (id: string, name: string, index: number): Track => ({
    id,
    name,
    color: TRACK_COLORS[index % TRACK_COLORS.length],
    regions: [],
    effects: [],
    volume: -12,
    pan: 0,
    muted: false,
    soloed: false,
    isImporting: false,
    isMaster: false,
});

/** The master is always the last track in the list. */
export const BAKED_IN_TRACKS: Track[] = [
    createTrack("beat", "Track 1", 0),
    createTrack("bass", "Track 2", 1),
    {
        ...createTrack(MASTER_TRACK_ID, "Master", 0),
        color: "oklch(0.7 0.02 275)",
        volume: 0,
        isMaster: true,
    },
];

export const BAKED_IN_LOOPS = [
    {
        trackId: "beat",
        audioId: "beat",
        name: "Beat",
        url: "/loops/beat.wav",
    },
    { trackId: "bass", audioId: "bass", name: "Bass", url: "/loops/bass.wav" },
];

/**
 * Whether a track can't be heard because it's muted, or because another track
 * is soloed and it isn't. Its regions are drawn faded, as in Logic.
 */
export const isTrackSilenced = (track: Track, tracks: Track[]) =>
    track.muted ||
    (!track.isMaster &&
        !track.soloed &&
        tracks.some(({ isMaster, soloed }) => !isMaster && soloed));

/** Creates a track with no audio that sits at `index` in the track list. */
export const createEmptyTrack = (id: string, index: number) =>
    createTrack(id, `Track ${index + 1}`, index);
