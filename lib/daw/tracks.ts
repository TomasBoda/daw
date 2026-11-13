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
 * instrument, which it always has. A bus plays the tracks routed to it, so
 * they can share its effects and fader, and holds no regions. The master is a
 * bus too: the last one, which plays to the speakers.
 */
export type TrackKind = "audio" | "instrument" | "bus";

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
    /**
     * The bus this track plays into: a bus track's id, or the master's, which
     * every new track starts on. Null only for the master, which plays to
     * the speakers. Buses never form a loop (see `canOutputTo`).
     */
    outputId: string | null;
    /** The bus every track ends up in, always last in the list. */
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
    outputId: MASTER_TRACK_ID,
    isMaster: false,
});

/** Until the last project or a new one has loaded, the song is just the master. */
export const INITIAL_TRACKS: Track[] = [
    {
        ...createTrack(MASTER_TRACK_ID, "Master"),
        color: MASTER_TRACK_COLOR,
        kind: "bus",
        volume: DEFAULT_MASTER_VOLUME_DB,
        outputId: null,
        isMaster: true,
    },
];

/**
 * The buses a track's sound passes through on its way to the speakers, nearest
 * first, ending with the master. It stops at a bus that is missing or already
 * passed, which the app never lets happen.
 */
export const getOutputPath = (track: Track, tracks: Track[]) => {
    const path: Track[] = [];
    let outputId = track.outputId;

    while (outputId !== null) {
        const bus = tracks.find(({ id }) => id === outputId);

        if (!bus || bus === track || path.includes(bus)) {
            break;
        }

        path.push(bus);
        outputId = bus.outputId;
    }

    return path;
};

/**
 * Whether `track` may play into `bus`: any bus but itself, and but one that
 * plays into it, which would feed its sound back into itself.
 */
export const canOutputTo = (track: Track, bus: Track, tracks: Track[]) =>
    !track.isMaster &&
    bus.kind === "bus" &&
    bus !== track &&
    !getOutputPath(bus, tracks).includes(track);

/** The buses a track can play into, the master first, as output menus list them. */
export const getOutputOptions = (track: Track, tracks: Track[]) => {
    const buses = tracks.filter((bus) => canOutputTo(track, bus, tracks));

    return [
        ...buses.filter(({ isMaster }) => isMaster),
        ...buses.filter(({ isMaster }) => !isMaster),
    ];
};

/** Worked out once for each version of the song, which never changes in place. */
const soloedOutIds = new WeakMap<Track[], Set<string>>();

/**
 * The tracks that soloing silences. A soloed track is heard along with every
 * bus it passes through, and a soloed bus along with every track that plays
 * into it, as in Logic. The master is never silenced. Tone's own solo can't
 * do this: it silences every channel that isn't soloed, buses included.
 */
export const getSoloedOutIds = (tracks: Track[]) => {
    const known = soloedOutIds.get(tracks);

    if (known) {
        return known;
    }

    const soloedOut = new Set<string>();

    if (tracks.some(({ isMaster, soloed }) => !isMaster && soloed)) {
        const paths = new Map(
            tracks.map((track) => [track.id, getOutputPath(track, tracks)])
        );
        const heard = new Set<string>();

        for (const track of tracks) {
            const path = paths.get(track.id) ?? [];

            if (track.soloed) {
                heard.add(track.id);
                path.forEach(({ id }) => heard.add(id));
            } else if (path.some(({ soloed }) => soloed)) {
                heard.add(track.id);
            }
        }

        for (const track of tracks) {
            if (!track.isMaster && !heard.has(track.id)) {
                soloedOut.add(track.id);
            }
        }
    }

    soloedOutIds.set(tracks, soloedOut);

    return soloedOut;
};

/**
 * Whether a track can't be heard: it or a bus it passes through is muted, or
 * soloing silences it. Its regions are drawn faded, as in Logic.
 */
export const isTrackSilenced = (track: Track, tracks: Track[]) =>
    track.muted ||
    getSoloedOutIds(tracks).has(track.id) ||
    getOutputPath(track, tracks).some(({ muted }) => muted);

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

/** Creates a bus, which plays into the master until it's routed elsewhere. */
export const createBusTrack = (id: string, name: string): Track => ({
    ...createTrack(id, name),
    kind: "bus",
});

/** The first of "Bus 1", "Bus 2"… that no track is called yet. */
export const getNewBusName = (tracks: Track[]) => {
    const names = new Set(tracks.map(({ name }) => name));
    let number = 1;

    while (names.has(`Bus ${number}`)) {
        number++;
    }

    return `Bus ${number}`;
};

/**
 * Whether a track can take regions from a track of `kind`. Regions keep to
 * their own kind of track, and buses, the master among them, hold none.
 */
export const canHoldRegions = (track: Track, kind: TrackKind) =>
    track.kind !== "bus" && track.kind === kind;

/** The kind of track a region belongs on. */
export const getRegionTrackKind = (region: Region): TrackKind =>
    region.kind === "midi" ? "instrument" : "audio";
