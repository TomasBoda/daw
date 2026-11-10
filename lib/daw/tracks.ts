import {
    DEFAULT_MASTER_VOLUME_DB,
    DEFAULT_TRACK_VOLUME_DB,
    MASTER_TRACK_COLOR,
    MASTER_TRACK_ID,
    NEW_TRACK_COLOR,
} from "../constants";

export interface Region {
    id: string;
    /** The decoded audio this region plays. Copies share the same audio. */
    audioId: string;
    name: string;
    /** Where the region begins on the timeline, in seconds. */
    startTime: number;
    /**
     * Where the region begins inside its audio. Above 0 once trimmed. Like
     * `duration` and `audioDuration`, it is measured in the stretched audio,
     * which is what plays, so it lines up with the timeline.
     */
    audioOffset: number;
    /** The length currently kept, in seconds. */
    duration: number;
    /** The full length of the audio, which trimming can never go past. */
    audioDuration: number;
    /**
     * How many times its original length the audio plays, with its pitch
     * kept: 1 as recorded, below 1 squashed (faster), above prolonged.
     */
    stretch: number;
}

export type RegionRange = Pick<
    Region,
    "startTime" | "audioOffset" | "duration"
>;

/** A range that also changes how far the audio is stretched. */
export type StretchRange = RegionRange &
    Pick<Region, "audioDuration" | "stretch">;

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

let nextId = 1;

export const createId = (prefix: string) => `${prefix}-${nextId++}`;

const createTrack = (id: string, name: string): Track => ({
    id,
    name,
    color: NEW_TRACK_COLOR,
    regions: [],
    effects: [],
    volume: DEFAULT_TRACK_VOLUME_DB,
    pan: 0,
    muted: false,
    soloed: false,
    isImporting: false,
    isMaster: false,
});

/** Until the last project or a new one has loaded, the song is just the master. */
export const INITIAL_TRACKS: Track[] = [
    {
        ...createTrack(MASTER_TRACK_ID, "Master"),
        color: MASTER_TRACK_COLOR,
        volume: DEFAULT_MASTER_VOLUME_DB,
        isMaster: true,
    },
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
    createTrack(id, `Track ${index + 1}`);

/** A new project's song: one empty track, then the master. */
export const createNewSongTracks = (): Track[] => [
    createEmptyTrack(createId("track"), 0),
    ...INITIAL_TRACKS,
];
