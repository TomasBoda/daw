import {
    DEFAULT_MASTER_VOLUME_DB,
    DEFAULT_TRACK_VOLUME_DB,
    MASTER_TRACK_COLOR,
    MASTER_TRACK_ID,
    NEW_TRACK_COLOR,
} from "../constants";

interface RegionBase {
    id: string;
    name: string;
    /** Where the region begins on the timeline, in seconds. */
    startTime: number;
    /**
     * How far into its content the region begins, in seconds: above 0 once
     * its start is trimmed. Trimming moves this with the start, so the
     * content stays where it is on the timeline.
     */
    offset: number;
    /** The length currently kept, in seconds. */
    duration: number;
}

export interface AudioRegion extends RegionBase {
    kind: "audio";
    /** The decoded audio this region plays. Copies share the same audio. */
    audioId: string;
    /**
     * The full length of the audio, which trimming can never go past. Like
     * `offset` and `duration`, it is measured in the stretched audio, which is
     * what plays, so it lines up with the timeline.
     */
    audioDuration: number;
    /**
     * How many times its original length the audio plays, with its pitch
     * kept: 1 as recorded, below 1 squashed (faster), above prolonged.
     */
    stretch: number;
}

/** One note of a MIDI region. */
export interface MidiNote {
    /** Unique within its region. See `getNoteKey`. */
    id: string;
    /** The MIDI note number, 0 to 127: 60 is middle C. */
    pitch: number;
    /**
     * Where it starts, in beats from the region's content start (`startTime`
     * less `offset`). In beats, so notes stay on the grid at any tempo.
     */
    start: number;
    /** Its length in beats. */
    duration: number;
    /** From 0 to 1. */
    velocity: number;
}

/**
 * Notes for an instrument track. Only notes that start inside the region
 * play, and they stop at its end. Trimming hides notes rather than deleting
 * them, as in Logic. The offset may go below 0, as a MIDI region can grow
 * leftwards past where it began.
 */
export interface MidiRegion extends RegionBase {
    kind: "midi";
    notes: MidiNote[];
}

export type Region = AudioRegion | MidiRegion;

export type RegionRange = Pick<Region, "startTime" | "offset" | "duration">;

/** A range that also changes how far the audio is stretched. */
export type StretchRange = RegionRange &
    Pick<AudioRegion, "audioDuration" | "stretch">;

/** Identifies a note across every region, for selecting it. */
export const getNoteKey = (regionId: string, noteId: string) =>
    `${regionId}/${noteId}`;

export interface EffectInstance {
    id: string;
    /** Which effect this is. See `EFFECTS` in `effects/registry.ts`. */
    type: string;
    values: Record<string, number>;
    bypassed: boolean;
}

/**
 * The instrument an instrument track plays. Its id names its editor window,
 * which shares the effect windows' stack.
 */
export interface InstrumentInstance {
    id: string;
    /** Which instrument this is. See `INSTRUMENTS` in `instruments/registry.ts`. */
    type: string;
    values: Record<string, number>;
}

/**
 * An audio track plays audio regions. An instrument track plays its
 * instrument, which it always has. The master counts as an audio track.
 */
export type TrackKind = "audio" | "instrument";

export interface Track {
    id: string;
    name: string;
    color: string;
    kind: TrackKind;
    /** Set exactly when `kind` is "instrument". */
    instrument: InstrumentInstance | null;
    /** Never overlap each other, and always suit the track's kind. */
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
    kind: "audio",
    instrument: null,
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

/** Creates an instrument track named after the instrument it plays, as in Logic. */
export const createInstrumentTrack = (
    id: string,
    instrument: InstrumentInstance,
    name: string
): Track => ({
    ...createTrack(id, name),
    kind: "instrument",
    instrument,
});

/**
 * Whether a track can take regions from a track of `kind`. Regions keep to
 * their own kind of track, and the master holds none.
 */
export const canHoldRegions = (track: Track, kind: TrackKind) =>
    !track.isMaster && track.kind === kind;

/** The kind of track a region belongs on. */
export const getRegionTrackKind = (region: Region): TrackKind =>
    region.kind === "midi" ? "instrument" : "audio";

/** A new project's song: one empty track, then the master. */
export const createNewSongTracks = (): Track[] => [
    createEmptyTrack(createId("track"), 0),
    ...INITIAL_TRACKS,
];
