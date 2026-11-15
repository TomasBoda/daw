"use client";

import {
    DEFAULT_BPM,
    DEFAULT_PROJECT_NAME,
    KEYBOARD_WINDOW_ID,
    MAX_VOLUME_DB,
    MIN_REGION_DURATION,
    MIN_VOLUME_DB,
    NORMALIZE_PEAK_DB,
} from "@/lib/constants";
import { DawEngine, type TransportState } from "@/lib/daw/DawEngine";
import type { EffectProcessor } from "@/lib/daw/effects/effect";
import { createEffectInstance } from "@/lib/daw/effects/registry";
import {
    createInstrumentInstance,
    DEFAULT_INSTRUMENT_TYPE,
    getInstrumentDefinition,
} from "@/lib/daw/instruments/registry";
import {
    getUsedAudioIds,
    ProjectFileError,
    readProjectArchive,
    writeProjectArchive,
    type Song,
} from "@/lib/daw/project";
import {
    createProjectFolder,
    ProjectFolder,
    readProjectFolder,
    type SaveProgress,
} from "@/lib/daw/projectFolder";
import {
    forgetProject,
    recallProject,
    rememberProject,
    type RememberedProject,
} from "@/lib/daw/projectMemory";
import { clearAudioCache } from "@/lib/daw/streaming/audioCache";
import { isTextEntry, withTimeout } from "@/lib/utils";
import {
    isProjectStillThere,
    canSaveProjectFolders,
    downloadArchiveFile,
    getHandleProjectName,
    getPickedProjectName,
    pickProjectFile,
    pickProjectFolder,
    pickProjectLocation,
    requestFileAccess,
    writeArchiveFile,
    writeAudioFile,
    type PickedProjectFile,
} from "@/lib/daw/projectFiles";
import { encodeMp3, encodeWav } from "@/lib/daw/audioEncoding";
import {
    getSongEnd,
    normalizeAudio,
    type BounceSettings,
    type RenderSpan,
} from "@/lib/daw/bounce";
import { formatCount } from "@/lib/daw/format";
import { loadLibrarySound, type LibrarySound } from "@/lib/daw/library/library";
import type { PreviewState } from "@/lib/daw/library/preview";
import { findFreeStart, isRangeFree, splitRegion } from "@/lib/daw/regions";
import {
    copyNotes,
    getPlacedNotes,
    type CopiedNote,
} from "@/lib/daw/noteEdits";
import {
    createMidiRegion,
    createNote,
    findFreeBar,
    findNoteRegion,
    fitRegionToNotes,
    toRegionBeats,
} from "@/lib/daw/midi";
import { clampPan } from "@/lib/daw/mixer";
import {
    clampBpm,
    clampSignature,
    DEFAULT_SIGNATURE,
    getSecondsPerBar,
    getTimelineBars,
    type Loop,
    type TimeSignature,
} from "@/lib/daw/timeline";
import {
    INITIAL_TRACKS,
    canHoldRegions,
    canOutputTo,
    createBusTrack,
    type AudioRegion,
    createEmptyTrack,
    createId,
    createInstrumentTrack,
    getNewBusName,
    getNoteKey,
    getRegionTrackKind,
    type EffectInstance,
    type MidiNote,
    type Region,
    type RegionRange,
    type StretchRange,
    type Track,
    type TrackKind,
} from "@/lib/daw/tracks";
import {
    createContext,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useInsertionEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from "react";

export type DawStatus = "loading" | "ready" | "error";

export interface OpeningProject {
    name: string;
    loaded: number;
    total: number;
}

type DawContextType = {
    tracks: Track[];
    timelineBars: number;
    timelineSeconds: number;
    bpm: number;
    /** Out-of-range values are moved to the nearest tempo allowed. */
    setBpm: (bpm: number) => void;
    /** How bars are counted. It only moves the grid, like the tempo. */
    signature: TimeSignature;
    /** Moves to the nearest signature the app counts in. */
    setSignature: (signature: TimeSignature) => void;
    isMetronomeOn: boolean;
    toggleMetronome: () => void;
    isMixerOpen: boolean;
    toggleMixer: () => void;
    /** The panel that shows every effect of the selected track side by side. */
    isEffectsPanelOpen: boolean;
    toggleEffectsPanel: () => void;
    /** The selected instrument track's notes, in the third bottom panel. */
    isPianoRollOpen: boolean;
    togglePianoRoll: () => void;
    /**
     * Shows a track in the piano roll, as double-clicking its region does,
     * scrolled to that region when one is given.
     */
    openPianoRoll: (trackId: string, regionId?: string) => void;
    /**
     * The region the piano roll was last asked to show. `count` tells a
     * request to show the same region again from the last one.
     */
    pianoRollRequest: PianoRollRequest | null;
    /**
     * Changes whenever another song replaces the open one (New, Open and the
     * empty song at startup), so views can start over: the tracks scroll back
     * to the top left and zoom out to fit.
     */
    songKey: number;
    /** The sound and instrument library, left of the track headers. */
    isLibraryOpen: boolean;
    toggleLibrary: () => void;
    status: DawStatus;
    /** A short-lived message about an action that could not be completed. */
    notice: string | null;
    projectName: string;
    hasUnsavedChanges: boolean;
    /**
     * Saves into the project's folder, or asks for a name and a place for one
     * if it has never been saved. Without folder access, downloads an archive.
     */
    saveProject: () => void;
    saveProjectAs: () => void;
    /**
     * True while a save that takes more than a moment writes, after any
     * picker has closed.
     */
    isSaving: boolean;
    /** How much audio a save has copied into the folder, when it copies any. */
    saveProgress: SaveProgress | null;
    /**
     * The project being opened and how much of its audio has loaded, once
     * opening takes more than a moment.
     */
    openingProject: OpeningProject | null;
    /** The name the Save As dialog suggests while it is open. */
    saveAsName: string | null;
    /** Goes on to pick where the project folder of this name goes. */
    confirmSaveAs: (name: string) => void;
    cancelSaveAs: () => void;
    /** Opens a project folder, or an archive without folder access. */
    openProject: () => void;
    /** Opens a single-file `.daw` archive. */
    openArchive: () => void;
    /** Saves the whole project as a single-file `.daw` archive, to share. */
    exportArchive: () => void;
    /** Starts an empty project, asking first if there are unsaved changes. */
    newProject: () => void;
    /**
     * Whether a new project is waiting to be told which tracks it starts
     * with. Until then its song is just the master.
     */
    isNewProjectDialogOpen: boolean;
    /** Gives the new project its tracks: audio tracks first, then instrument. */
    createNewProject: (audioTracks: number, instrumentTracks: number) => void;
    /**
     * Whether the app has just opened and is asking what to work on: the
     * recent project, another one, or a new one.
     */
    isStartDialogOpen: boolean;
    /**
     * The name of the project that was last opened or saved to a folder,
     * while the start dialog can offer it: it is still where it was, as far
     * as the browser will say before the user allows it to be read again.
     */
    recentProjectName: string | null;
    /** Asks for the recent project's file, straight from a click, and opens it. */
    openRecentProject: () => void;
    /** Goes from the start dialog on to the New Project dialog. */
    chooseNewProject: () => void;
    /** Whether the New Project dialog came from the start dialog. */
    canReturnToStart: boolean;
    returnToStart: () => void;
    /**
     * What unsaved changes are holding up, such as "start a new project",
     * while the user decides whether to save them.
     */
    unsavedChangesAction: string | null;
    /** Saves, then carries on. Cancelling the save keeps the question open. */
    saveAndContinue: () => void;
    discardAndContinue: () => void;
    cancelUnsavedChanges: () => void;
    /** Renders the song, or its loop, as heard and saves it as audio. */
    bounceSong: (settings: BounceSettings) => void;
    isBouncing: boolean;
    isBounceDialogOpen: boolean;
    setBounceDialogOpen: (isOpen: boolean) => void;
    /** A track waiting for the user to confirm its removal. */
    trackPendingRemoval: Track | null;
    confirmTrackRemoval: () => void;
    cancelTrackRemoval: () => void;
    /**
     * Where File → Clear Audio Cache… is: asking for confirmation, or
     * clearing, which ends in a reload.
     */
    cacheClear: "asking" | "clearing" | null;
    requestCacheClear: () => void;
    cancelCacheClear: () => void;
    /**
     * Deletes all the decoded audio the app keeps in the browser, forgets the
     * recent project and starts the app over. The open song is closed first,
     * as it plays from that audio, so unsaved changes are lost.
     */
    confirmCacheClear: () => void;
    /** The rate audio plays at, which bounces default to. */
    getSampleRate: () => number;
    /** The main selected track: the one the effects panel, paste and Delete use. */
    selectedTrackId: string | null;
    /** Every selected track, the main one included. */
    selectedTrackIds: string[];
    /** The main selected region: the one copy and split use. */
    selectedRegionId: string | null;
    /** Every selected region, the main one included. */
    selectedRegionIds: string[];
    /** The notes selected in the piano roll, by `getNoteKey`. */
    selectedNoteKeys: string[];
    selectNotes: (keys: string[]) => void;
    /**
     * Adds an empty MIDI region to an instrument track, filling what's free
     * of the bar holding `seconds`, and selects it.
     */
    addMidiRegion: (trackId: string, seconds: number) => void;
    /**
     * Adds a note `beats` long at `seconds`, into the track's region there,
     * or a new one-bar region. Returns its key, or null when there's no room.
     */
    drawNote: (
        trackId: string,
        seconds: number,
        pitch: number,
        beats: number
    ) => string | null;
    /**
     * Replaces regions' notes, by region id. A region grows to fit notes that
     * run past its end.
     */
    setRegionNotes: (notes: Map<string, MidiNote[]>) => void;
    /** The floating keyboard that plays the selected instrument track live. */
    isKeyboardOpen: boolean;
    toggleKeyboard: () => void;
    /** Holds a note on a track's instrument until `stopNote`, as a key does. */
    startNote: (trackId: string, pitch: number, velocity: number) => void;
    stopNote: (trackId: string, pitch: number) => void;
    /** Plays one note on a track's instrument, as picking it in the piano roll does. */
    auditionNote: (trackId: string, pitch: number) => void;
    /**
     * Open effect and instrument windows, by effect or instrument id, from
     * the back of the stack to the front.
     */
    openEffectIds: string[];
    /** The section that repeats during playback, if there is one. */
    loop: Loop | null;
    setLoop: (loop: Loop | null) => void;
    transportState: TransportState;
    play: () => void;
    /** Like `play`, but stays at the playhead instead of jumping to a loop. */
    resume: () => void;
    pause: () => void;
    stop: () => void;
    reset: () => void;
    seek: (seconds: number) => void;
    /**
     * Adds a track above the master and selects it. An instrument track plays
     * `instrumentType`, or the default instrument.
     */
    addTrack: (kind: TrackKind, instrumentType?: string) => void;
    /**
     * Routes a track into a bus, or the master. Like Track Color, it applies
     * to every selected track that may play into that bus.
     */
    setTrackOutput: (trackId: string, outputId: string) => void;
    /**
     * Adds a bus under a track, or the lowest selected one, routes them all
     * into it and selects it, to mix and treat them as one.
     */
    routeToNewBus: (trackId: string) => void;
    /**
     * Adds a track right below with the same settings and effects but no
     * regions, and selects it.
     */
    duplicateTrack: (trackId: string) => void;
    /** Deletes a track, asking first if it has regions. */
    requestTrackRemoval: (trackId: string) => void;
    /**
     * The Edit menu and its shortcuts. Each returns whether it applied. Copy
     * and paste take the notes selected in the piano roll while it's open,
     * and otherwise the main selected region.
     */
    copySelection: () => boolean;
    /** Whether Copy has notes or a region to copy. */
    canCopy: boolean;
    pasteAtPlayhead: () => boolean;
    deleteSelection: () => boolean;
    /**
     * Selects everything in the part of the app last clicked: every track
     * after the sidebar or the mixer, every region after the timeline, and
     * every note of the track shown after the piano roll.
     */
    selectAll: () => boolean;
    splitSelectedRegion: () => void;
    /** Whether anything has been copied to paste. */
    hasClipboard: boolean;
    importAudio: (trackId: string, file: File) => Promise<void>;
    /**
     * Adds a track for each file, named after it and in the order given, with
     * its audio at the playhead. Tracks whose file can't be read go again.
     */
    importAudioFiles: (files: File[]) => Promise<void>;
    /**
     * Adds a library sound to the main selected track, in the first free spot
     * at or after the playhead.
     */
    addLibrarySound: (sound: LibrarySound) => Promise<void>;
    /** Plays a library sound from its start, apart from the song. */
    previewLibrarySound: (sound: LibrarySound) => void;
    /** Plays a few notes on an instrument with its default sound. */
    previewInstrument: (type: string) => void;
    /**
     * Loads an instrument from the library onto the main selected track when
     * it is an instrument track, or else onto a new instrument track.
     */
    loadLibraryInstrument: (type: string) => void;
    stopLibraryPreview: () => void;
    /**
     * Moves regions together: `deltaSeconds` along the timeline and
     * `deltaLanes` tracks down. The caller has checked every spot is free.
     */
    moveRegions: (
        regionIds: string[],
        deltaSeconds: number,
        deltaLanes: number
    ) => void;
    /** Copies regions with the same offsets, and selects the copies. */
    copyRegions: (
        regionIds: string[],
        deltaSeconds: number,
        deltaLanes: number
    ) => void;
    trimRegions: (ranges: Map<string, RegionRange>) => void;
    /**
     * Squashes or prolongs regions to these ranges, once their stretched
     * audio has rendered. Resolves when they have changed.
     */
    stretchRegions: (ranges: Map<string, StretchRange>) => Promise<void>;
    /**
     * Selects exactly these regions, as a selection rectangle does, leaving
     * the selected tracks alone. The first becomes the main region.
     */
    selectRegions: (regionIds: string[]) => void;
    /** See `TrackSelectMode`. Defaults to selecting only this track. */
    selectTrack: (trackId: string, mode?: TrackSelectMode) => void;
    /**
     * Selects a region alone, or with "toggle" adds it to the selected regions
     * or takes it out, as Cmd+click does. Null selects just the track.
     */
    selectRegion: (
        trackId: string,
        regionId: string | null,
        mode?: "only" | "toggle"
    ) => void;
    setTrackVolume: (id: string, volume: number) => void;
    setTrackColor: (id: string, color: string) => void;
    /** Out-of-range values move to the nearest side. */
    setTrackPan: (id: string, pan: number) => void;
    toggleTrackMute: (id: string) => void;
    toggleTrackSolo: (id: string) => void;
    /**
     * Moves a track so it sits before the one currently at `toIndex`. The
     * master always stays last.
     */
    moveTrack: (trackId: string, toIndex: number) => void;
    /** Ignores a name that is empty once trimmed. */
    renameTrack: (id: string, name: string) => void;
    /**
     * Swaps an instrument track's instrument for another at its defaults. A
     * track still named after its old instrument takes the new one's name.
     */
    setTrackInstrument: (trackId: string, type: string) => void;
    setInstrumentValue: (trackId: string, param: string, value: number) => void;
    addEffect: (trackId: string, type: string) => void;
    replaceEffect: (trackId: string, effectId: string, type: string) => void;
    removeEffect: (trackId: string, effectId: string) => void;
    /** Moves an effect so it sits before the one currently at `toIndex`. */
    moveEffect: (trackId: string, effectId: string, toIndex: number) => void;
    setEffectValue: (
        trackId: string,
        effectId: string,
        param: string,
        value: number
    ) => void;
    toggleEffectBypass: (trackId: string, effectId: string) => void;
    /**
     * Opens an effect's or instrument's window, or brings it to the front if
     * already open.
     */
    openEffectWindow: (effectId: string) => void;
    closeEffectWindow: (effectId: string) => void;
    subscribePlayhead: (listener: () => void) => () => void;
    getPlayhead: () => number;
    getWaveform: (audioId: string) => string | undefined;
    /** The loudest point of the audio a region shows, from 0 to 1. */
    getRegionPeak: (region: AudioRegion) => number;
    getEffectProcessor: (effectId: string) => EffectProcessor | undefined;
    getTrackLevel: (trackId: string) => number;
    subscribeLibraryPreview: (listener: () => void) => () => void;
    getLibraryPreview: () => PreviewState | null;
};

type BottomPanel = "mixer" | "effects" | "pianoRoll";

interface PianoRollRequest {
    regionId: string;
    count: number;
}

/** What Copy took, for Paste: a region, or notes from the piano roll. */
type Clipboard =
    { kind: "region"; region: Region } | { kind: "notes"; notes: CopiedNote[] };

/**
 * How a press on a track changes the selection. "only" selects just that
 * track, "toggle" adds it or takes it out, as Cmd+click does, "range" selects
 * every track from the main one to it, as Shift+click does, and "keep" leaves
 * a selection that already holds it, so a control can change every track in it.
 */
export type TrackSelectMode = "only" | "toggle" | "range" | "keep";

/**
 * The part of the app last clicked, which Select All acts on, as the area
 * with key focus does in Logic. Elements name theirs in `data-focus-area`.
 */
type FocusArea = "tracks" | "timeline" | "pianoRoll";

const isFocusArea = (value: unknown): value is FocusArea =>
    value === "tracks" || value === "timeline" || value === "pianoRoll";

interface Selection {
    /** The main selected track, which is always among `trackIds`. */
    trackId: string | null;
    /**
     * The main selected region. Clicking it selects its track too, but one a
     * selection rectangle picked can be on any track.
     */
    regionId: string | null;
    trackIds: string[];
    /** The selected regions, which may be on any tracks. */
    regionIds: string[];
}

/** Selects one track alone, and optionally one of its regions. */
const selectOnly = (
    trackId: string | null,
    regionId: string | null = null
): Selection => ({
    trackId,
    regionId,
    trackIds: trackId ? [trackId] : [],
    regionIds: regionId ? [regionId] : [],
});

const DawContext = createContext<DawContextType | undefined>(undefined);

type DawAction = (...args: never[]) => unknown;

/** Every function `useDaw` offers, and none of its state. */
export type DawActions = {
    [
        K in keyof DawContextType as DawContextType[K] extends DawAction
            ? K
            : never
    ]: DawContextType[K];
};

const DawActionsContext = createContext<DawActions | undefined>(undefined);

/**
 * The same object for the app's whole life, whose functions always run the
 * latest version of each action. Components that only call actions read it
 * through `useDawActions` instead of `useDaw`, so a change anywhere in the
 * song, such as turning a knob, doesn't re-render every track's controls.
 */
const createDawActions = () => {
    let latest: DawContextType | null = null;
    const cache = new Map<PropertyKey, DawAction>();
    const proxy = new Proxy({} as DawActions, {
        get: (_, key) => {
            let action = cache.get(key);

            if (!action) {
                action = (...args) => {
                    // Actions run from handlers and effects, never during
                    // the first render, before this is set.
                    if (!latest) {
                        throw new Error(
                            `${String(key)} ran before the DAW was ready`
                        );
                    }

                    return (latest[key as keyof DawActions] as DawAction)(
                        ...args
                    );
                };
                cache.set(key, action);
            }

            return action;
        },
    });

    return {
        proxy,
        update: (context: DawContextType) => {
            latest = context;
        },
    };
};

interface PendingAction {
    /** Finishes the sentence "…if you … without saving". */
    action: string;
    proceed: () => void;
}

interface DawProviderProps {
    children: ReactNode;
}

const NOTICE_DURATION = 4000;
/**
 * How long startup waits for the browser to recall the last project or say
 * whether it may still open its file. Both normally answer at once.
 */
const STARTUP_CHECK_TIMEOUT = 3000;
/** A save or open quicker than this never shows its progress dialog. */
const PROGRESS_DIALOG_DELAY = 300;

/** A remembered project the app can open again: a folder or an archive. */
type ReopenableProject = Exclude<RememberedProject, { kind: "new" }>;

/** A project picked to open. Only a folder can be saved into. */
type ProjectSource =
    | { kind: "folder"; handle: FileSystemDirectoryHandle }
    | { kind: "archive"; picked: PickedProjectFile };

const getSourceName = (source: ProjectSource) =>
    source.kind === "folder"
        ? source.handle.name
        : getPickedProjectName(source.picked);

const getRememberedSource = (source: ProjectSource): RememberedProject => {
    if (source.kind === "folder") {
        return { kind: "folder", handle: source.handle };
    }

    const { handle } = source.picked;

    return handle ? { kind: "file", handle } : { kind: "new" };
};

const getServerPlayhead = () => 0;
const getServerTransportState = (): TransportState => "stopped";
const getServerLibraryPreview = () => null;

/**
 * Moves (or with `isCopy` copies) regions by the same amounts. The regions keep
 * their order on each track, and tracks they don't touch are left as they are.
 */
const shiftRegions = (
    tracks: Track[],
    regionIds: Set<string>,
    deltaSeconds: number,
    deltaLanes: number,
    isCopy: boolean,
    copyIds?: Map<string, string>
) => {
    const arriving = new Map<number, Region[]>();

    tracks.forEach((track, index) => {
        for (const region of track.regions) {
            if (regionIds.has(region.id)) {
                const shifted = {
                    ...region,
                    id: copyIds?.get(region.id) ?? region.id,
                    startTime: region.startTime + deltaSeconds,
                };

                arriving.set(index + deltaLanes, [
                    ...(arriving.get(index + deltaLanes) ?? []),
                    shifted,
                ]);
            }
        }
    });

    return tracks.map((track, index) => {
        const staying = isCopy
            ? track.regions
            : track.regions.filter(({ id }) => !regionIds.has(id));
        const added = arriving.get(index) ?? [];

        return staying.length === track.regions.length && added.length === 0
            ? track
            : { ...track, regions: [...staying, ...added] };
    });
};

/**
 * Where the selected track goes when regions move `deltaLanes` tracks: along
 * with the main region when it was on that track, as clicking a region selects
 * its track. Null leaves it, as for regions a selection rectangle picked.
 */
const getFollowingTrackId = (
    tracks: Track[],
    { trackId, regionId }: Selection,
    deltaLanes: number
) => {
    const index = tracks.findIndex(({ regions }) =>
        regions.some(({ id }) => id === regionId)
    );

    if (index === -1 || tracks[index].id !== trackId) {
        return null;
    }

    return tracks[index + deltaLanes]?.id ?? null;
};

/** A region or track named after its file, without the extension. */
const getAudioName = (file: File) => file.name.replace(/\.[^.]+$/, "");

export const DawProvider = ({ children }: DawProviderProps) => {
    const [engine] = useState(() => new DawEngine());
    const [tracks, setTracks] = useState(INITIAL_TRACKS);
    const [status, setStatus] = useState<DawStatus>("loading");
    const [notice, setNotice] = useState<string | null>(null);
    const [selection, setSelection] = useState<Selection>(selectOnly(null));
    const [songKey, setSongKey] = useState(0);
    const [isNewProjectDialogOpen, setIsNewProjectDialogOpen] = useState(false);
    const [openEffectIds, setOpenEffectIds] = useState<string[]>([]);
    const [loop, setLoop] = useState<Loop | null>(null);
    const [bpm, setBpm] = useState(DEFAULT_BPM);
    const [signature, setSignature] = useState(DEFAULT_SIGNATURE);
    const [isMetronomeOn, setIsMetronomeOn] = useState(false);
    // Only one panel fits below the tracks, so opening one closes the other.
    const [bottomPanel, setBottomPanel] = useState<BottomPanel | null>(null);
    const isMixerOpen = bottomPanel === "mixer";
    const isEffectsPanelOpen = bottomPanel === "effects";
    const isPianoRollOpen = bottomPanel === "pianoRoll";
    const [selectedNoteKeys, setSelectedNoteKeys] = useState<string[]>([]);
    const [pianoRollRequest, setPianoRollRequest] =
        useState<PianoRollRequest | null>(null);
    const [isLibraryOpen, setIsLibraryOpen] = useState(false);
    const [clipboard, setClipboard] = useState<Clipboard | null>(null);
    const [projectName, setProjectName] = useState(DEFAULT_PROJECT_NAME);
    /** The song as last saved or opened, which edits are compared against. */
    const [savedSong, setSavedSong] = useState<Song | null>(null);
    /** Where the project is saved, which only browsers with file access have. */
    const [projectFolder, setProjectFolder] = useState<ProjectFolder | null>(
        null
    );
    /** Browsers refuse a second file picker while one is open. */
    const isProjectTaskRunning = useRef(false);
    const [isBouncing, setIsBouncing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [saveProgress, setSaveProgress] = useState<SaveProgress | null>(null);
    const [saveAsName, setSaveAsName] = useState<string | null>(null);
    const [openingProject, setOpeningProject] = useState<OpeningProject | null>(
        null
    );
    /** Counts loads, so one that was aborted can't hide a newer one's dialog. */
    const latestLoad = useRef(0);
    /** Resolves the open Save As dialog's question with a name, or null. */
    const answerSaveAs = useRef<((name: string | null) => void) | null>(null);
    /**
     * True from the app opening until a project is opened or created. The
     * start dialog shows meanwhile, or the New Project dialog it leads to.
     */
    const [isStarting, setIsStarting] = useState(false);
    const [cacheClear, setCacheClear] = useState<"asking" | "clearing" | null>(
        null
    );
    const [recentProject, setRecentProject] =
        useState<ReopenableProject | null>(null);
    const [isBounceDialogOpen, setBounceDialogOpen] = useState(false);
    const [pendingRemovalId, setPendingRemovalId] = useState<string | null>(
        null
    );
    /** Held up by unsaved changes until the user saves or discards them. */
    const [pendingAction, setPendingAction] = useState<PendingAction | null>(
        null
    );
    const trackPendingRemoval =
        tracks.find(({ id }) => id === pendingRemovalId) ?? null;
    const timelineBars = getTimelineBars(tracks, bpm, signature, loop);
    const timelineSeconds = timelineBars * getSecondsPerBar(bpm, signature);

    /**
     * The song as it is now, for a save that has finished writing to check
     * which audio is still in use.
     */
    const latestSong = useRef({ tracks, clipboard });

    useEffect(() => {
        latestSong.current = { tracks, clipboard };
    }, [tracks, clipboard]);

    // Copies audio into the project folder as soon as the song uses it, as
    // Logic does, so a save only has to write project.json.
    useEffect(() => {
        if (!projectFolder) {
            return;
        }

        for (const audioId of getUsedAudioIds(tracks)) {
            const file = engine.getAudioFile(audioId);

            projectFolder.prepareAudio(audioId, file)?.then((copy) => {
                if (copy) {
                    engine.setAudioFile(audioId, copy);
                }
            });
        }
    }, [engine, tracks, projectFolder]);

    const hasUnsavedChanges =
        savedSong !== null &&
        (savedSong.tracks !== tracks ||
            savedSong.loop !== loop ||
            savedSong.bpm !== bpm ||
            savedSong.signature !== signature);

    /** Opens a panel, or hides it when it's already the one showing. */
    const toggleBottomPanel = useCallback(
        (panel: BottomPanel) =>
            setBottomPanel((current) => (current === panel ? null : panel)),
        []
    );

    /**
     * The tracks a change to `trackId` applies to: every selected track when
     * it is one of several selected, otherwise just itself.
     */
    const getAffectedIds = useCallback(
        (trackId: string) =>
            new Set(
                selection.trackIds.length > 1 &&
                    selection.trackIds.includes(trackId)
                    ? selection.trackIds
                    : [trackId]
            ),
        [selection]
    );

    // Mute and solo set every affected track to the clicked track's new state.
    const toggleTrackMute = useCallback(
        (trackId: string) => {
            const ids = getAffectedIds(trackId);

            setTracks((current) => {
                const muted = !current.find(({ id }) => id === trackId)?.muted;

                return current.map((track) =>
                    ids.has(track.id) ? { ...track, muted } : track
                );
            });
        },
        [getAffectedIds]
    );

    const toggleTrackSolo = useCallback(
        (trackId: string) => {
            const ids = getAffectedIds(trackId);

            setTracks((current) => {
                const soloed = !current.find(({ id }) => id === trackId)
                    ?.soloed;

                // The master has no solo.
                return current.map((track) =>
                    ids.has(track.id) && !track.isMaster
                        ? { ...track, soloed }
                        : track
                );
            });
        },
        [getAffectedIds]
    );

    // Volume and pan move every affected track by the same amount, like Logic's
    // selected faders, each stopping at its own limits.
    const setTrackVolume = useCallback(
        (trackId: string, volume: number) => {
            const ids = getAffectedIds(trackId);

            setTracks((current) => {
                const from = current.find(({ id }) => id === trackId)?.volume;

                if (from === undefined) {
                    return current;
                }

                return current.map((track) => {
                    if (track.id === trackId) {
                        return { ...track, volume };
                    }

                    return ids.has(track.id)
                        ? {
                              ...track,
                              volume: Math.min(
                                  Math.max(
                                      track.volume + volume - from,
                                      MIN_VOLUME_DB
                                  ),
                                  MAX_VOLUME_DB
                              ),
                          }
                        : track;
                });
            });
        },
        [getAffectedIds]
    );

    const setTrackPan = useCallback(
        (trackId: string, pan: number) => {
            const ids = getAffectedIds(trackId);

            setTracks((current) => {
                const from = current.find(({ id }) => id === trackId)?.pan;

                if (from === undefined) {
                    return current;
                }

                // The master has no pan, so it stays centred.
                return current.map((track) =>
                    ids.has(track.id) && !track.isMaster
                        ? {
                              ...track,
                              pan:
                                  Math.round(
                                      clampPan(
                                          track.id === trackId
                                              ? pan
                                              : track.pan + pan - from
                                      ) * 100
                                  ) / 100,
                          }
                        : track
                );
            });
        },
        [getAffectedIds]
    );

    const setTrackColor = useCallback(
        (trackId: string, color: string) => {
            const ids = getAffectedIds(trackId);

            // The master keeps its own grey.
            setTracks((current) =>
                current.map((track) =>
                    ids.has(track.id) && !track.isMaster
                        ? { ...track, color }
                        : track
                )
            );
        },
        [getAffectedIds]
    );

    const transportState = useSyncExternalStore(
        engine.subscribeTransportState,
        engine.getTransportState,
        getServerTransportState
    );

    const updateTrack = useCallback(
        (id: string, update: (track: Track) => Partial<Track>) => {
            setTracks((current) =>
                current.map((track) =>
                    track.id === id ? { ...track, ...update(track) } : track
                )
            );
        },
        []
    );

    /**
     * Moves regions' edges on any track, leaving the rest of each one as it
     * is. Only audio regions take a `StretchRange`.
     */
    const updateRegions = useCallback(
        (changes: Map<string, RegionRange | StretchRange>) =>
            setTracks((current) =>
                current.map((track) =>
                    track.regions.some(({ id }) => changes.has(id))
                        ? {
                              ...track,
                              regions: track.regions.map((region) => {
                                  const change = changes.get(region.id);

                                  return change
                                      ? ({ ...region, ...change } as Region)
                                      : region;
                              }),
                          }
                        : track
                )
            ),
        []
    );

    /**
     * Puts audio on a track in the first free spot at or after the playhead,
     * with the track's importing spinner showing until it has decoded.
     */
    const placeAudio = useCallback(
        async (
            trackId: string,
            loadFile: () => Promise<File>,
            failureNotice: string
        ) => {
            const regionId = createId("region");
            const position = engine.getPosition();

            setNotice(null);
            updateTrack(trackId, () => ({ isImporting: true }));

            try {
                const file = await loadFile();
                const { audioId, duration } = await engine.importAudio(file);

                updateTrack(trackId, ({ regions }) => ({
                    isImporting: false,
                    regions: [
                        ...regions,
                        {
                            kind: "audio",
                            id: regionId,
                            audioId,
                            name: getAudioName(file),
                            startTime: findFreeStart(
                                regions,
                                position,
                                duration
                            ),
                            offset: 0,
                            duration,
                            audioDuration: duration,
                            stretch: 1,
                        },
                    ],
                }));
            } catch (error) {
                console.warn("Failed to import audio", error);
                updateTrack(trackId, () => ({ isImporting: false }));
                setNotice(failureNotice);
            }
        },
        [engine, updateTrack]
    );

    const updateEffects = useCallback(
        (
            trackId: string,
            update: (effects: EffectInstance[]) => EffectInstance[]
        ) => {
            updateTrack(trackId, ({ effects }) => ({
                effects: update(effects),
            }));
        },
        [updateTrack]
    );

    const updateEffect = useCallback(
        (
            trackId: string,
            effectId: string,
            update: (effect: EffectInstance) => Partial<EffectInstance>
        ) => {
            updateEffects(trackId, (effects) =>
                effects.map((effect) =>
                    effect.id === effectId
                        ? { ...effect, ...update(effect) }
                        : effect
                )
            );
        },
        [updateEffects]
    );

    const isKeyboardOpen = openEffectIds.includes(KEYBOARD_WINDOW_ID);

    const toggleKeyboard = useCallback(
        () =>
            setOpenEffectIds((current) =>
                current.includes(KEYBOARD_WINDOW_ID)
                    ? current.filter((id) => id !== KEYBOARD_WINDOW_ID)
                    : [...current, KEYBOARD_WINDOW_ID]
            ),
        []
    );

    const openEffectWindow = useCallback((effectId: string) => {
        setOpenEffectIds((current) =>
            current[current.length - 1] === effectId
                ? current
                : [...current.filter((id) => id !== effectId), effectId]
        );
    }, []);

    const closeEffectWindow = useCallback((effectId: string) => {
        setOpenEffectIds((current) => current.filter((id) => id !== effectId));
    }, []);

    /** Adds a copy of a region to a track and selects the copy. */
    const copyRegion = useCallback(
        (source: Region, toTrackId: string, startTime: number) => {
            const copy = { ...source, id: createId("region"), startTime };

            updateTrack(toTrackId, ({ regions }) => ({
                regions: [...regions, copy],
            }));
            setSelection(selectOnly(toTrackId, copy.id));
        },
        [updateTrack]
    );

    const addTrack = useCallback(
        (kind: TrackKind, instrumentType = DEFAULT_INSTRUMENT_TYPE) => {
            const id = createId("track");

            setTracks((current) => {
                // Right under the selection, as in Logic: below the lowest
                // selected track. With only the master selected it goes
                // above the master, which always stays last.
                const lowestSelected = current.findLastIndex(
                    (track) =>
                        !track.isMaster && selection.trackIds.includes(track.id)
                );
                const index =
                    lowestSelected === -1
                        ? current.length - 1
                        : lowestSelected + 1;

                const added = {
                    audio: () => createEmptyTrack(id, current.length - 1),
                    instrument: () =>
                        createInstrumentTrack(
                            id,
                            createInstrumentInstance(instrumentType),
                            getInstrumentDefinition(instrumentType).name
                        ),
                    bus: () => createBusTrack(id, getNewBusName(current)),
                }[kind]();

                return [
                    ...current.slice(0, index),
                    added,
                    ...current.slice(index),
                ];
            });
            setSelection(selectOnly(id, null));
        },
        [selection.trackIds]
    );

    const setTrackOutput = useCallback(
        (trackId: string, outputId: string) => {
            const ids = getAffectedIds(trackId);

            setTracks((current) => {
                const bus = current.find(({ id }) => id === outputId);

                if (!bus) {
                    return current;
                }

                // A selected bus can't play into itself, nor into a bus
                // that plays into it, so those stay as they are.
                return current.map((track) =>
                    ids.has(track.id) &&
                    track.outputId !== outputId &&
                    canOutputTo(track, bus, current)
                        ? { ...track, outputId }
                        : track
                );
            });
        },
        [getAffectedIds]
    );

    const routeToNewBus = useCallback(
        (trackId: string) => {
            const ids = getAffectedIds(trackId);
            const id = createId("track");

            setTracks((current) => {
                const lowest = current.findLastIndex(
                    (track) => !track.isMaster && ids.has(track.id)
                );

                if (lowest === -1) {
                    return current;
                }

                const routed = current.map((track) =>
                    ids.has(track.id) && !track.isMaster
                        ? { ...track, outputId: id }
                        : track
                );

                return [
                    ...routed.slice(0, lowest + 1),
                    // It plays into the master, so it can't close a loop.
                    createBusTrack(id, getNewBusName(current)),
                    ...routed.slice(lowest + 1),
                ];
            });
            setSelection(selectOnly(id, null));
        },
        [getAffectedIds]
    );

    // Like Track Color, it changes every selected instrument track.
    const setTrackInstrument = useCallback(
        (trackId: string, type: string) => {
            const ids = getAffectedIds(trackId);
            const changing = tracks.filter(
                (track) =>
                    ids.has(track.id) &&
                    track.instrument &&
                    track.instrument.type !== type
            );

            if (changing.length === 0) {
                return;
            }

            const replacements = new Map(
                changing.map((track) => [
                    track.id,
                    createInstrumentInstance(type),
                ])
            );
            const { name } = getInstrumentDefinition(type);

            setTracks((current) =>
                current.map((track) => {
                    const replacement = replacements.get(track.id);

                    if (!replacement || !track.instrument) {
                        return track;
                    }

                    const oldName = getInstrumentDefinition(
                        track.instrument.type
                    ).name;

                    return {
                        ...track,
                        instrument: replacement,
                        name: track.name === oldName ? name : track.name,
                    };
                })
            );
            // An open window stays open on the new instrument, but browsing
            // the library doesn't open one for each.
            setOpenEffectIds((current) =>
                current.map((windowId) => {
                    const track = changing.find(
                        ({ instrument }) => instrument?.id === windowId
                    );

                    return (
                        (track && replacements.get(track.id)?.id) ?? windowId
                    );
                })
            );
        },
        [tracks, getAffectedIds]
    );

    /** Deletes a track with its regions and effects. There's no undo. */
    const removeTrack = useCallback(
        (trackId: string) => {
            const index = tracks.findIndex(({ id }) => id === trackId);
            const track = tracks[index];

            if (!track || track.isMaster) {
                return;
            }

            const remaining = tracks.filter(({ id }) => id !== trackId);
            // As in Logic, the track below takes the selection, or the one
            // above when the last track goes.
            const neighbour = [remaining[index], remaining[index - 1]].find(
                (candidate) => candidate && !candidate.isMaster
            );
            const windowIds = new Set([
                ...track.effects.map(({ id }) => id),
                ...(track.instrument ? [track.instrument.id] : []),
            ]);

            // The tracks a deleted bus played go on to wherever it went.
            setTracks((current) =>
                current.flatMap((each) => {
                    if (each.id === trackId) {
                        return [];
                    }

                    return each.outputId === trackId
                        ? [{ ...each, outputId: track.outputId }]
                        : [each];
                })
            );
            setOpenEffectIds((current) =>
                current.filter((id) => !windowIds.has(id))
            );
            setSelection(selectOnly(neighbour?.id ?? null, null));
        },
        [tracks]
    );

    /**
     * Deletes a track, but asks first when it holds audio, as there's no
     * undo. Backspace and the track menu both come through here.
     */
    const requestTrackRemoval = useCallback(
        (trackId: string) => {
            const track = tracks.find(({ id }) => id === trackId);

            if (!track) {
                return;
            }

            if (track.isMaster) {
                setNotice("The master track can't be deleted");
            } else if (track.regions.length > 0) {
                setPendingRemovalId(track.id);
            } else {
                removeTrack(track.id);
            }
        },
        [tracks, removeTrack]
    );

    /** The notes selected in the piano roll, while it's open. */
    const selectedNotes = useMemo(() => {
        const track = tracks.find(({ id }) => id === selection.trackId);
        const keys = new Set(selectedNoteKeys);

        return isPianoRollOpen && track?.kind === "instrument"
            ? getPlacedNotes(track, bpm).filter(({ key }) => keys.has(key))
            : [];
    }, [tracks, selection, selectedNoteKeys, isPianoRollOpen, bpm]);

    /**
     * Copies the notes selected in the piano roll, or else the selected
     * region. Returns whether there was anything to copy.
     */
    const copySelection = useCallback(() => {
        if (selectedNotes.length > 0) {
            setClipboard({
                kind: "notes",
                notes: copyNotes(selectedNotes, bpm),
            });

            return true;
        }

        const region = tracks
            .flatMap(({ regions }) => regions)
            .find(({ id }) => id === selection.regionId);

        if (region) {
            setClipboard({ kind: "region", region });
        }

        return region !== undefined;
    }, [tracks, selection, selectedNotes, bpm]);

    /**
     * Pastes copied notes at the playhead, as Logic does: into the selected
     * instrument track's region there, which grows to fit them, or into a new
     * region for that bar. The pasted notes become the selection.
     */
    const pasteNotes = useCallback(
        (track: Track, notes: CopiedNote[]) => {
            if (track.kind !== "instrument") {
                setNotice("Notes can only be pasted on an instrument track");

                return;
            }

            const position = engine.getPosition();
            const existing = findNoteRegion(
                track.regions,
                position,
                bpm,
                signature
            );
            const span = existing
                ? null
                : findFreeBar(
                      track.regions,
                      position,
                      bpm,
                      signature,
                      MIN_REGION_DURATION
                  );
            const region =
                existing ??
                (span &&
                    createMidiRegion(
                        track.name,
                        span.startTime,
                        span.duration
                    ));

            if (!region) {
                setNotice("There's no room for the notes here");

                return;
            }

            const start = toRegionBeats(region, position, bpm);
            const pasted = notes.map((note) =>
                createNote({
                    pitch: note.pitch,
                    start: start + note.offset,
                    duration: note.duration,
                    velocity: note.velocity,
                })
            );
            const updated = fitRegionToNotes(
                { ...region, notes: [...region.notes, ...pasted] },
                track.regions.filter(({ id }) => id !== region.id),
                bpm,
                signature
            );

            updateTrack(track.id, ({ regions }) => ({
                regions: existing
                    ? regions.map((each) =>
                          each.id === updated.id ? updated : each
                      )
                    : [...regions, updated],
            }));
            setSelectedNoteKeys(
                pasted.map(({ id }) => getNoteKey(updated.id, id))
            );
            setNotice(null);
        },
        [engine, bpm, signature, updateTrack]
    );

    /**
     * Pastes what was copied into the selected track at the playhead.
     * Returns whether there was something to paste and somewhere to put it.
     */
    const pasteAtPlayhead = useCallback(() => {
        const track = tracks.find(({ id }) => id === selection.trackId);

        if (!clipboard || !track) {
            return false;
        }

        if (clipboard.kind === "notes") {
            pasteNotes(track, clipboard.notes);

            return true;
        }

        const copiedRegion = clipboard.region;

        if (track.isMaster) {
            setNotice("Regions can't be placed on the master track");

            return true;
        }

        if (track.kind === "bus") {
            setNotice("Regions can't be placed on a bus track");

            return true;
        }

        if (!canHoldRegions(track, getRegionTrackKind(copiedRegion))) {
            setNotice(
                copiedRegion.kind === "audio"
                    ? "Audio regions can't go on an instrument track"
                    : "MIDI regions can only go on an instrument track"
            );

            return true;
        }

        const startTime = engine.getPosition();

        if (!isRangeFree(track.regions, startTime, copiedRegion.duration)) {
            setNotice("Can't paste here: it would overlap another region");

            return true;
        }

        copyRegion(copiedRegion, track.id, startTime);
        setNotice(null);

        return true;
    }, [engine, tracks, selection, clipboard, copyRegion, pasteNotes]);

    /**
     * Deletes the selected region, or else the selected track. Returns whether
     * anything was selected.
     */
    const deleteSelection = useCallback(() => {
        const track = tracks.find(({ id }) => id === selection.trackId);

        if (!track) {
            return false;
        }

        // In the piano roll, the notes picked there go first.
        const noteKeys = new Set(selectedNoteKeys);
        const notesToDelete = isPianoRollOpen
            ? track.regions.filter(
                  (region) =>
                      region.kind === "midi" &&
                      region.notes.some(({ id }) =>
                          noteKeys.has(getNoteKey(region.id, id))
                      )
              )
            : [];

        if (notesToDelete.length > 0) {
            const regionIds = new Set(notesToDelete.map(({ id }) => id));

            updateTrack(track.id, ({ regions }) => ({
                regions: regions.map((region) =>
                    region.kind === "midi" && regionIds.has(region.id)
                        ? {
                              ...region,
                              notes: region.notes.filter(
                                  ({ id }) =>
                                      !noteKeys.has(getNoteKey(region.id, id))
                              ),
                          }
                        : region
                ),
            }));
            setSelectedNoteKeys([]);
        } else if (selection.regionIds.length > 0) {
            const regionIds = new Set(selection.regionIds);

            setTracks((current) =>
                current.map((each) =>
                    each.regions.some(({ id }) => regionIds.has(id))
                        ? {
                              ...each,
                              regions: each.regions.filter(
                                  ({ id }) => !regionIds.has(id)
                              ),
                          }
                        : each
                )
            );
            setSelection(selectOnly(track.id, null));
        } else {
            requestTrackRemoval(track.id);
        }

        return true;
    }, [
        tracks,
        selection,
        requestTrackRemoval,
        isPianoRollOpen,
        selectedNoteKeys,
        updateTrack,
    ]);

    /**
     * Logic's Split at Playhead, for every selected region the playhead
     * crosses. The right halves are left selected.
     */
    const splitSelectedRegion = useCallback(() => {
        const selected = tracks.flatMap((track) =>
            track.regions
                .filter(({ id }) => selection.regionIds.includes(id))
                .map((region) => ({ track, region }))
        );

        if (selected.length === 0) {
            setNotice("Select a region to split it");

            return;
        }

        const time = engine.getPosition();
        const crossed = selected.filter(
            ({ region }) =>
                time > region.startTime &&
                time < region.startTime + region.duration
        );

        if (crossed.length === 0) {
            setNotice(
                selected.length === 1
                    ? "Move the playhead over the region to split it"
                    : "Move the playhead over a selected region to split it"
            );

            return;
        }

        const splits = crossed.flatMap(({ track, region }) => {
            const halves = splitRegion(
                region,
                time,
                createId("region"),
                bpm / 60
            );

            return halves ? [{ trackId: track.id, region, halves }] : [];
        });
        const tooClose = crossed.length - splits.length;

        if (splits.length === 0) {
            setNotice(
                tooClose === 1
                    ? "Too close to the region's edge to split"
                    : "Too close to the regions' edges to split"
            );

            return;
        }

        const halvesById = new Map(
            splits.map(({ region, halves }) => [region.id, halves])
        );
        const mainSplit =
            splits.find(({ region }) => region.id === selection.regionId) ??
            splits[splits.length - 1];

        setTracks((current) =>
            current.map((track) =>
                track.regions.some(({ id }) => halvesById.has(id))
                    ? {
                          ...track,
                          regions: track.regions.flatMap(
                              (candidate) =>
                                  halvesById.get(candidate.id) ?? [candidate]
                          ),
                      }
                    : track
            )
        );
        setSelection({
            trackId: mainSplit.trackId,
            regionId: mainSplit.halves[1].id,
            trackIds: [mainSplit.trackId],
            regionIds: splits.map(({ halves }) => halves[1].id),
        });
        setNotice(
            tooClose === 0
                ? null
                : `Couldn't split ${formatCount(tooClose, "region")}: too close to the edge`
        );
    }, [engine, tracks, selection, bpm]);

    /** Asks the Save As dialog's question: resolves with a name, or null. */
    const askSaveAsName = useCallback(
        () =>
            new Promise<string | null>((resolve) => {
                answerSaveAs.current = resolve;
                setSaveAsName(projectName);
            }),
        [projectName]
    );

    const answerSaveAsName = useCallback((name: string | null) => {
        setSaveAsName(null);
        answerSaveAs.current?.(name);
        answerSaveAs.current = null;
    }, []);

    /**
     * Resolves with whether the project was saved, not cancelled or failed.
     * `asNew` asks for a new folder even when the project has one.
     */
    const saveTo = useCallback(
        async (asNew: boolean) => {
            if (isProjectTaskRunning.current || status !== "ready") {
                return false;
            }

            isProjectTaskRunning.current = true;

            const song = { tracks, loop, bpm, signature };
            let savingTimer: ReturnType<typeof setTimeout> | undefined;
            // Only once a place is chosen, so it never covers the picker, and
            // only if the save takes a moment, so a quick one doesn't flash.
            const startSaving = () => {
                savingTimer = setTimeout(
                    () => setIsSaving(true),
                    PROGRESS_DIALOG_DELAY
                );
            };

            try {
                if (!canSaveProjectFolders()) {
                    startSaving();
                    await downloadArchiveFile(
                        (write) =>
                            writeProjectArchive(
                                song,
                                engine.getAudioFile,
                                write
                            ),
                        projectName
                    );
                    setSavedSong(song);
                    setNotice(null);
                    rememberProject({ kind: "new" });

                    return true;
                }

                let folder = asNew ? null : projectFolder;

                if (!folder) {
                    const name = await askSaveAsName();

                    if (name === null) {
                        return false;
                    }

                    // Straight from the dialog's click, which the picker needs.
                    const location = await pickProjectLocation();

                    if (!location) {
                        return false;
                    }

                    startSaving();
                    folder = await createProjectFolder(location, name);
                } else {
                    startSaving();
                }

                await folder.save(
                    song,
                    engine.getAudioFile,
                    (audioId, file) => engine.setAudioFile(audioId, file),
                    setSaveProgress
                );

                setProjectFolder(folder);
                setProjectName(folder.name);
                setSavedSong(song);
                setNotice(null);
                rememberProject({ kind: "folder", handle: folder.handle });

                // Only once the song is safely written. Whatever is in use
                // by now stays, including edits made during the save.
                const latest = latestSong.current;
                const used = getUsedAudioIds(latest.tracks);

                if (
                    latest.clipboard?.kind === "region" &&
                    latest.clipboard.region.kind === "audio"
                ) {
                    used.add(latest.clipboard.region.audioId);
                }

                await folder
                    .removeUnusedAudio(used)
                    .then((removed) => engine.releaseAudio(removed))
                    .catch((error: unknown) => {
                        console.warn("Couldn't remove unused audio", error);
                    });

                return true;
            } catch (error) {
                console.warn("Failed to save project", error);
                setNotice(`Couldn't save "${projectName}"`);

                return false;
            } finally {
                clearTimeout(savingTimer);
                setIsSaving(false);
                setSaveProgress(null);
                isProjectTaskRunning.current = false;
            }
        },
        [
            engine,
            tracks,
            loop,
            bpm,
            signature,
            status,
            projectName,
            projectFolder,
            askSaveAsName,
        ]
    );

    const saveProject = useCallback(() => saveTo(false), [saveTo]);
    const saveProjectAs = useCallback(() => saveTo(true), [saveTo]);

    /** Saves a single-file copy to share. The project stays where it is. */
    const exportArchive = useCallback(async () => {
        if (isProjectTaskRunning.current || status !== "ready") {
            return;
        }

        isProjectTaskRunning.current = true;

        const song = { tracks, loop, bpm, signature };
        let savingTimer: ReturnType<typeof setTimeout> | undefined;

        try {
            await writeArchiveFile(
                (write) =>
                    writeProjectArchive(song, engine.getAudioFile, write),
                projectName,
                () => {
                    savingTimer = setTimeout(
                        () => setIsSaving(true),
                        PROGRESS_DIALOG_DELAY
                    );
                }
            );
        } catch (error) {
            console.warn("Failed to export the project", error);
            setNotice(`Couldn't export "${projectName}"`);
        } finally {
            clearTimeout(savingTimer);
            setIsSaving(false);
            isProjectTaskRunning.current = false;
        }
    }, [engine, tracks, loop, bpm, signature, status, projectName]);

    const bounceSong = useCallback(
        async (settings: BounceSettings) => {
            if (isProjectTaskRunning.current || status !== "ready") {
                return;
            }

            const span: RenderSpan =
                settings.range === "loop" && loop
                    ? loop
                    : { start: 0, end: getSongEnd(tracks) };

            if (span.end <= span.start) {
                setNotice("There's no audio to bounce yet");

                return;
            }

            isProjectTaskRunning.current = true;
            setNotice(null);

            // Later edits don't change a bounce that has already started.
            const song = tracks;

            try {
                await writeAudioFile(
                    async () => {
                        const audio = await engine.bounce(song, {
                            span,
                            sampleRate: settings.sampleRate,
                            includeTail: settings.includeTail,
                        });

                        if (!audio) {
                            throw new Error("The span has no length");
                        }

                        if (settings.normalize) {
                            normalizeAudio(audio, NORMALIZE_PEAK_DB);
                        }

                        return settings.format === "wav"
                            ? encodeWav(audio, settings.wavBitDepth)
                            : encodeMp3(audio, settings.mp3Bitrate);
                    },
                    projectName,
                    settings.format,
                    () => setIsBouncing(true)
                );
            } catch (error) {
                console.warn("Failed to bounce the song", error);
                setNotice(`Couldn't bounce "${projectName}"`);
            } finally {
                setIsBouncing(false);
                isProjectTaskRunning.current = false;
            }
        },
        [engine, tracks, loop, status, projectName]
    );

    /** Swaps in a whole song, as opening or starting a project does. */
    const replaceSong = useCallback(
        (song: Song, name: string, folder: ProjectFolder | null) => {
            setTracks(song.tracks);
            setLoop(song.loop);
            setBpm(song.bpm);
            setSignature(song.signature);
            setSavedSong(song);
            setProjectName(name);
            setProjectFolder(folder);
            // The first track starts selected, so its keys and panels work.
            setSelection(
                selectOnly(
                    song.tracks.find(({ isMaster }) => !isMaster)?.id ?? null
                )
            );
            // The keyboard isn't part of the song, so it stays open.
            setOpenEffectIds((current) =>
                current.filter((id) => id === KEYBOARD_WINDOW_ID)
            );
            // Its audio belongs to the project that was just closed.
            setClipboard(null);
            setSongKey((current) => current + 1);
        },
        []
    );

    /** Replaces the whole song with a project, once its audio has decoded. */
    const loadProject = useCallback(
        async (source: ProjectSource, signal?: AbortSignal) => {
            const isFolder = source.kind === "folder";
            const opening: OpeningProject = {
                name: getSourceName(source),
                loaded: 0,
                total: 0,
            };
            const load = ++latestLoad.current;
            let isShown = false;
            const showOpening = () => {
                if (isShown && load === latestLoad.current) {
                    setOpeningProject({ ...opening });
                }
            };
            // Only once it takes a moment, so a quick open doesn't flash it.
            const showTimer = setTimeout(() => {
                isShown = true;
                showOpening();
            }, PROGRESS_DIALOG_DELAY);

            try {
                const project = isFolder
                    ? await readProjectFolder(source.handle)
                    : {
                          ...(await readProjectArchive(source.picked.file)),
                          folder: null,
                      };

                opening.total = project.audioFiles.size;
                showOpening();

                await engine.replaceAudio(project.audioFiles, {
                    signal,
                    stretched: project.tracks.flatMap(({ regions }) =>
                        regions.filter((region) => region.kind === "audio")
                    ),
                    isOwned: isFolder,
                    onProgress: (loaded) => {
                        opening.loaded = loaded;
                        showOpening();
                    },
                });

                replaceSong(
                    {
                        tracks: project.tracks,
                        loop: project.loop,
                        bpm: project.bpm,
                        signature: project.signature,
                    },
                    getSourceName(source),
                    project.folder
                );
                setStatus("ready");
                setIsStarting(false);
                setIsNewProjectDialogOpen(false);

                if (project.skippedInstruments.length > 0) {
                    setNotice(
                        `Unknown instruments were replaced: ${project.skippedInstruments.join(", ")}`
                    );
                } else if (project.skippedEffects.length > 0) {
                    setNotice(
                        `Skipped unknown effects: ${project.skippedEffects.join(", ")}`
                    );
                }
            } finally {
                clearTimeout(showTimer);

                if (load === latestLoad.current) {
                    setOpeningProject(null);
                }
            }
        },
        [engine, replaceSong]
    );

    /** Runs `proceed` at once, or after the user saves or discards changes. */
    const proceedPastUnsavedChanges = useCallback(
        (action: string, proceed: () => void) => {
            if (hasUnsavedChanges) {
                setPendingAction({ action, proceed });
            } else {
                proceed();
            }
        },
        [hasUnsavedChanges]
    );

    /** Resolves with whether the project opened. If not, a notice says why. */
    const openPickedProject = useCallback(
        async (source: ProjectSource) => {
            if (isProjectTaskRunning.current) {
                return false;
            }

            isProjectTaskRunning.current = true;
            setStatus("loading");
            setNotice(null);

            try {
                await loadProject(source);
                rememberProject(getRememberedSource(source));

                return true;
            } catch (error) {
                console.warn("Failed to open project", error);
                setNotice(
                    error instanceof ProjectFileError
                        ? error.message
                        : "Couldn't open that project"
                );
                // The song that was open is still there, untouched.
                setStatus("ready");

                return false;
            } finally {
                isProjectTaskRunning.current = false;
            }
        },
        [loadProject]
    );

    /** Asks for a project, then opens it once unsaved changes are dealt with. */
    const pickAndOpen = useCallback(
        async (pick: () => Promise<ProjectSource | null>) => {
            if (isProjectTaskRunning.current || status !== "ready") {
                return;
            }

            isProjectTaskRunning.current = true;

            let source: ProjectSource | null = null;

            try {
                source = await pick();
            } catch (error) {
                console.warn("Failed to pick a project", error);
                setNotice("Couldn't open that project");
            } finally {
                isProjectTaskRunning.current = false;
            }

            if (source) {
                const chosen = source;

                // Asked after picking, since the picker has to open straight
                // from the user's click.
                proceedPastUnsavedChanges(
                    `open "${getSourceName(chosen)}"`,
                    () => openPickedProject(chosen)
                );
            }
        },
        [status, proceedPastUnsavedChanges, openPickedProject]
    );

    const openArchive = useCallback(
        () =>
            pickAndOpen(async () => {
                const picked = await pickProjectFile();

                return picked && { kind: "archive", picked };
            }),
        [pickAndOpen]
    );

    const openProject = useCallback(() => {
        if (!canSaveProjectFolders()) {
            return openArchive();
        }

        return pickAndOpen(async () => {
            const handle = await pickProjectFolder();

            return handle && { kind: "folder", handle };
        });
    }, [pickAndOpen, openArchive]);

    /**
     * Swaps in an empty song, just the master: what shows behind the start
     * dialog, and behind the New Project dialog until it says which tracks
     * the project starts with. The remembered project is left alone, so the
     * start dialog can still offer it after a File → New and a reload.
     */
    const replaceWithEmptySong = useCallback(
        async (signal?: AbortSignal) => {
            await engine.replaceAudio(new Map(), { signal });
            replaceSong(
                {
                    tracks: INITIAL_TRACKS,
                    loop: null,
                    bpm: DEFAULT_BPM,
                    signature: DEFAULT_SIGNATURE,
                },
                DEFAULT_PROJECT_NAME,
                null
            );
            setStatus("ready");
        },
        [engine, replaceSong]
    );

    // Replaces the song again rather than adding to it, so the new project
    // starts saved, with its first track selected, like an opened one.
    const createNewProject = useCallback(
        (audioTracks: number, instrumentTracks: number) => {
            const { name } = getInstrumentDefinition(DEFAULT_INSTRUMENT_TYPE);

            replaceSong(
                {
                    tracks: [
                        ...Array.from({ length: audioTracks }, (_, index) =>
                            createEmptyTrack(createId("track"), index)
                        ),
                        ...Array.from({ length: instrumentTracks }, () =>
                            createInstrumentTrack(
                                createId("track"),
                                createInstrumentInstance(
                                    DEFAULT_INSTRUMENT_TYPE
                                ),
                                name
                            )
                        ),
                        ...INITIAL_TRACKS,
                    ],
                    loop: null,
                    bpm: DEFAULT_BPM,
                    signature: DEFAULT_SIGNATURE,
                },
                DEFAULT_PROJECT_NAME,
                null
            );
            setIsNewProjectDialogOpen(false);
            setIsStarting(false);
        },
        [replaceSong]
    );

    const confirmCacheClear = useCallback(async () => {
        if (isProjectTaskRunning.current) {
            return;
        }

        isProjectTaskRunning.current = true;
        setCacheClear("clearing");

        try {
            // The open song plays from the cache, so it has to go first.
            await replaceWithEmptySong();
            await Promise.all([clearAudioCache(), forgetProject()]);
            // Starts over on the start dialog, with nothing left in memory
            // that points into the cache.
            window.location.reload();
        } catch (error) {
            console.warn("Couldn't clear the audio cache", error);
            setCacheClear(null);
            // The song is already closed, so there is nothing to go back to.
            setIsStarting(true);
            setNotice("Couldn't clear the audio cache");
            isProjectTaskRunning.current = false;
        }
    }, [replaceWithEmptySong]);

    const startNewProject = useCallback(async () => {
        if (isProjectTaskRunning.current) {
            return;
        }

        isProjectTaskRunning.current = true;

        try {
            await replaceWithEmptySong();
            setIsNewProjectDialogOpen(true);
            setNotice(null);
        } finally {
            isProjectTaskRunning.current = false;
        }
    }, [replaceWithEmptySong]);

    /**
     * Opens the project the start dialog offers as recent. The browser forgets
     * its permission to the project on reload and only asks again from a
     * click, so this has to be called straight from one. A project that can't
     * be opened after all, as it was moved, deleted or refused, is no longer
     * offered, and the start dialog stays open with a notice.
     */
    const openRecentProject = useCallback(async () => {
        if (!recentProject || isProjectTaskRunning.current) {
            return;
        }

        const name = getHandleProjectName(recentProject.handle);
        const isGranted = await requestFileAccess(recentProject.handle).catch(
            () => false
        );

        if (!isGranted) {
            setNotice(`"${name}" can't be opened without your permission`);

            return;
        }

        let source: ProjectSource;

        try {
            source =
                recentProject.kind === "folder"
                    ? { kind: "folder", handle: recentProject.handle }
                    : {
                          kind: "archive",
                          picked: {
                              file: await recentProject.handle.getFile(),
                              handle: recentProject.handle,
                          },
                      };
        } catch (error) {
            console.warn("Couldn't read the recent project", error);
            setRecentProject(null);
            setNotice(`Couldn't open "${name}". It was moved or deleted`);

            return;
        }

        if (!(await openPickedProject(source))) {
            setRecentProject(null);
        }
    }, [recentProject, openPickedProject]);

    const newProject = useCallback(() => {
        if (isProjectTaskRunning.current || status !== "ready") {
            return;
        }

        proceedPastUnsavedChanges("start a new project", startNewProject);
    }, [status, proceedPastUnsavedChanges, startNewProject]);

    // Nothing opens by itself: the start dialog asks, and offers the project
    // that was open last if it is still where it was.
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;

        const start = async () => {
            // Neither check needs the user, so neither may keep the app
            // loading: a project that can't be recalled isn't offered, and
            // one that can't be checked is, as opening it will find out.
            const remembered = await withTimeout(
                recallProject(),
                STARTUP_CHECK_TIMEOUT,
                () => {
                    console.warn("Recalling the last project timed out");

                    return null;
                }
            );

            signal.throwIfAborted();

            const recent =
                remembered && remembered.kind !== "new" ? remembered : null;
            const isStillThere =
                recent !== null &&
                (await withTimeout(
                    isProjectStillThere(recent.handle),
                    STARTUP_CHECK_TIMEOUT,
                    () => {
                        console.warn("Checking the last project timed out");

                        return true;
                    }
                ));

            signal.throwIfAborted();

            await replaceWithEmptySong(signal);
            setRecentProject(isStillThere ? recent : null);
            setIsStarting(true);
        };

        start()
            .catch(async (error: unknown) => {
                if (signal.aborted) {
                    return;
                }

                console.warn("Couldn't check the last project", error);
                await replaceWithEmptySong(signal);
                setIsStarting(true);
            })
            .catch((error: unknown) => {
                if (!signal.aborted) {
                    console.error("Failed to start", error);
                    setStatus("error");
                }
            });

        return () => {
            controller.abort();
            engine.unload();
        };
    }, [engine, replaceWithEmptySong]);

    useEffect(() => {
        engine.syncTracks(tracks, timelineSeconds);
    }, [engine, tracks, timelineSeconds]);

    useEffect(() => {
        engine.setBpm(bpm);
    }, [engine, bpm]);

    useEffect(() => {
        engine.setSignature(signature);
    }, [engine, signature]);

    useEffect(() => {
        engine.setMetronomeEnabled(isMetronomeOn);
    }, [engine, isMetronomeOn]);

    useEffect(() => {
        engine.setLoop(loop);
    }, [engine, loop]);

    useEffect(() => {
        if (!notice) {
            return;
        }

        const timeout = setTimeout(() => setNotice(null), NOTICE_DURATION);

        return () => clearTimeout(timeout);
    }, [notice]);

    /** The part of the app last clicked, which Select All acts on. */
    const focusArea = useRef<FocusArea>("timeline");

    useEffect(() => {
        const handlePointerDown = (event: PointerEvent) => {
            const area =
                event.target instanceof Element
                    ? event.target
                          .closest("[data-focus-area]")
                          ?.getAttribute("data-focus-area")
                    : null;

            // Menus, dialogs and the control bar leave it where it was.
            if (isFocusArea(area)) {
                focusArea.current = area;
            }
        };

        // Capturing, as some gestures stop the press from bubbling.
        window.addEventListener("pointerdown", handlePointerDown, true);

        return () =>
            window.removeEventListener("pointerdown", handlePointerDown, true);
    }, []);

    // Opening the piano roll, or a region in it, gives it the focus, as its
    // notes are what the user turned to. Closing it hands the focus back.
    useEffect(() => {
        if (isPianoRollOpen) {
            focusArea.current = "pianoRoll";
        } else if (focusArea.current === "pianoRoll") {
            focusArea.current = "timeline";
        }
    }, [isPianoRollOpen, pianoRollRequest]);

    const selectAll = useCallback(() => {
        const area = focusArea.current;

        if (area === "pianoRoll") {
            const track = tracks.find(({ id }) => id === selection.trackId);

            if (track?.kind !== "instrument") {
                return false;
            }

            setSelectedNoteKeys(
                getPlacedNotes(track, bpm).map(({ key }) => key)
            );

            return true;
        }

        if (area === "tracks") {
            // Not the master, which a change to every track, such as
            // pulling their faders down, isn't meant for.
            const trackIds = tracks
                .filter(({ isMaster }) => !isMaster)
                .map(({ id }) => id);

            if (trackIds.length === 0) {
                return false;
            }

            setSelectedNoteKeys([]);
            setSelection((current) => ({
                trackId:
                    current.trackId && trackIds.includes(current.trackId)
                        ? current.trackId
                        : trackIds[0],
                regionId: null,
                trackIds,
                regionIds: [],
            }));

            return true;
        }

        const regionIds = tracks.flatMap(({ regions }) =>
            regions.map(({ id }) => id)
        );

        if (regionIds.length === 0) {
            return false;
        }

        // Like a selection rectangle, it leaves the selected tracks alone.
        setSelectedNoteKeys([]);
        setSelection((current) => ({
            ...current,
            regionId:
                current.regionId && regionIds.includes(current.regionId)
                    ? current.regionId
                    : regionIds[0],
            regionIds,
        }));

        return true;
    }, [tracks, selection.trackId, bpm]);

    useEffect(() => {
        const togglePlayback = (event: KeyboardEvent) => {
            // Also stops a focused button from being pressed by this key.
            event.preventDefault();

            if (engine.getTransportState() === "playing") {
                engine.pause();
            } else if (status === "ready") {
                engine.play();
            }
        };

        const goToStart = (event: KeyboardEvent) => {
            event.preventDefault();
            engine.seek(0);
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            const key = event.key.toLowerCase();
            const isCommand = event.metaKey || event.ctrlKey;
            // Otherwise the browser's own save and open would take over.
            const isProjectShortcut = isCommand && (key === "s" || key === "o");

            // A dialog handles its own keys, such as Enter and Escape.
            const isDialogOpen =
                isSaving ||
                openingProject !== null ||
                saveAsName !== null ||
                isStarting ||
                cacheClear !== null ||
                isBounceDialogOpen ||
                pendingRemovalId !== null ||
                pendingAction !== null ||
                isNewProjectDialogOpen;

            if (
                event.repeat ||
                isDialogOpen ||
                (isTextEntry(event.target) && !isProjectShortcut)
            ) {
                return;
            }

            if (isCommand) {
                // Only claimed when they act, so text can still be copied.
                if (key === "c") {
                    if (copySelection()) {
                        event.preventDefault();
                    }
                } else if (key === "a") {
                    // Also stops the browser from selecting the page's text.
                    event.preventDefault();
                    selectAll();
                } else if (key === "x") {
                    // Cmd+X (or Ctrl+X) splits rather than cuts, as nothing
                    // here is cut to a clipboard.
                    event.preventDefault();
                    splitSelectedRegion();
                } else if (key === "v") {
                    if (pasteAtPlayhead()) {
                        event.preventDefault();
                    }
                } else if (key === "s") {
                    // Also stops the browser from saving the web page.
                    event.preventDefault();

                    if (event.shiftKey) {
                        saveProjectAs();
                    } else {
                        saveProject();
                    }
                } else if (key === "o") {
                    event.preventDefault();
                    openProject();
                } else if (key === "b") {
                    event.preventDefault();

                    if (status === "ready") {
                        setBounceDialogOpen(true);
                    }
                } else if (key === "m") {
                    // Also stops the browser from minimising the window.
                    event.preventDefault();
                    toggleBottomPanel("mixer");
                } else if (key === "e") {
                    event.preventDefault();
                    toggleBottomPanel("effects");
                } else if (key === "p") {
                    // Also stops the browser from printing the page.
                    event.preventDefault();
                    toggleBottomPanel("pianoRoll");
                } else if (key === "k") {
                    event.preventDefault();
                    toggleKeyboard();
                } else if (key === "l") {
                    // Also stops the browser from focusing its address bar.
                    event.preventDefault();
                    setIsLibraryOpen((current) => !current);
                }
            } else if (key === "backspace" || key === "delete") {
                if (deleteSelection()) {
                    event.preventDefault();
                }
            } else if (key === " ") {
                togglePlayback(event);
            } else if (key === "enter") {
                goToStart(event);
            } else if (key === "k") {
                setIsMetronomeOn((current) => !current);
            } else if (key === "m" || key === "s") {
                // Logic's keys for muting and soloing the selected tracks.
                if (!selection.trackId) {
                    return;
                }

                if (key === "m") {
                    toggleTrackMute(selection.trackId);
                } else {
                    toggleTrackSolo(selection.trackId);
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [
        engine,
        tracks,
        selection,
        status,
        updateTrack,
        copyRegion,
        saveProject,
        saveProjectAs,
        saveAsName,
        openingProject,
        openProject,
        requestTrackRemoval,
        isBounceDialogOpen,
        pendingRemovalId,
        pendingAction,
        isNewProjectDialogOpen,
        cacheClear,
        isSaving,
        isStarting,
        toggleBottomPanel,
        toggleKeyboard,
        toggleTrackMute,
        toggleTrackSolo,
        copySelection,
        pasteAtPlayhead,
        deleteSelection,
        selectAll,
        splitSelectedRegion,
    ]);

    const context = useMemo<DawContextType>(() => {
        // The panel already shows these, so a new window would only cover it.
        const isShownInEffectsPanel = (trackId: string) =>
            isEffectsPanelOpen && selection.trackId === trackId;

        return {
            tracks,
            timelineBars,
            timelineSeconds,
            bpm,
            setBpm: (value) => setBpm(clampBpm(value)),
            signature,
            setSignature: (value) => {
                const next = clampSignature(value);

                // The same signature stays the same object, so setting it
                // again doesn't count as a change to save.
                setSignature((current) =>
                    current.beats === next.beats && current.unit === next.unit
                        ? current
                        : next
                );
            },
            isMetronomeOn,
            toggleMetronome: () => setIsMetronomeOn((current) => !current),
            isMixerOpen,
            toggleMixer: () => toggleBottomPanel("mixer"),
            isEffectsPanelOpen,
            toggleEffectsPanel: () => toggleBottomPanel("effects"),
            isPianoRollOpen,
            togglePianoRoll: () => toggleBottomPanel("pianoRoll"),
            pianoRollRequest,
            songKey,
            openPianoRoll: (trackId, regionId) => {
                setBottomPanel("pianoRoll");

                if (regionId) {
                    setPianoRollRequest((current) => ({
                        regionId,
                        count: (current?.count ?? 0) + 1,
                    }));
                }

                setSelection((current) =>
                    current.trackId === trackId
                        ? current
                        : { ...current, trackId, trackIds: [trackId] }
                );
            },
            selectedNoteKeys,
            selectNotes: setSelectedNoteKeys,
            addMidiRegion: (trackId, seconds) => {
                const track = tracks.find(({ id }) => id === trackId);

                if (track?.kind !== "instrument") {
                    return;
                }

                const span = findFreeBar(
                    track.regions,
                    seconds,
                    bpm,
                    signature,
                    MIN_REGION_DURATION
                );

                if (!span) {
                    setNotice("There's no room for a region here");

                    return;
                }

                const region = createMidiRegion(
                    track.name,
                    span.startTime,
                    span.duration
                );

                updateTrack(trackId, ({ regions }) => ({
                    regions: [...regions, region],
                }));
                setSelection(selectOnly(trackId, region.id));
            },
            drawNote: (trackId, seconds, pitch, beats) => {
                const track = tracks.find(({ id }) => id === trackId);

                if (track?.kind !== "instrument") {
                    return null;
                }

                const existing = findNoteRegion(
                    track.regions,
                    seconds,
                    bpm,
                    signature
                );
                const span = existing
                    ? null
                    : findFreeBar(
                          track.regions,
                          seconds,
                          bpm,
                          signature,
                          MIN_REGION_DURATION
                      );

                if (!existing && !span) {
                    setNotice("There's no room for a region here");

                    return null;
                }

                const region =
                    existing ??
                    createMidiRegion(
                        track.name,
                        span!.startTime,
                        span!.duration
                    );
                const note = createNote({
                    pitch,
                    start: toRegionBeats(region, seconds, bpm),
                    duration: beats,
                });
                const others = track.regions.filter(
                    ({ id }) => id !== region.id
                );
                const updated = fitRegionToNotes(
                    { ...region, notes: [...region.notes, note] },
                    others,
                    bpm,
                    signature
                );

                updateTrack(trackId, () => ({
                    regions: existing
                        ? track.regions.map((each) =>
                              each.id === updated.id ? updated : each
                          )
                        : [...track.regions, updated],
                }));

                return getNoteKey(updated.id, note.id);
            },
            setRegionNotes: (notes) =>
                setTracks((current) =>
                    current.map((track) =>
                        track.regions.some(({ id }) => notes.has(id))
                            ? {
                                  ...track,
                                  regions: track.regions.map((region) => {
                                      const regionNotes = notes.get(region.id);

                                      return regionNotes &&
                                          region.kind === "midi"
                                          ? fitRegionToNotes(
                                                {
                                                    ...region,
                                                    notes: regionNotes,
                                                },
                                                track.regions.filter(
                                                    ({ id }) => id !== region.id
                                                ),
                                                bpm,
                                                signature
                                            )
                                          : region;
                                  }),
                              }
                            : track
                    )
                ),
            isKeyboardOpen,
            toggleKeyboard,
            startNote: engine.startNote,
            stopNote: engine.stopNote,
            auditionNote: (trackId, pitch) => {
                engine.auditionNote(trackId, pitch).catch((error) => {
                    console.warn("Failed to play a note", error);
                });
            },
            isLibraryOpen,
            toggleLibrary: () => setIsLibraryOpen((current) => !current),
            status,
            notice,
            projectName,
            hasUnsavedChanges,
            saveProject,
            saveProjectAs,
            isSaving,
            saveProgress,
            openingProject,
            saveAsName,
            confirmSaveAs: answerSaveAsName,
            cancelSaveAs: () => answerSaveAsName(null),
            openProject,
            openArchive,
            exportArchive,
            newProject,
            isNewProjectDialogOpen,
            createNewProject,
            // Hidden while a project it was asked for opens, so only that
            // project's progress shows. It comes back if the project can't
            // be opened after all, as the status is ready again.
            isStartDialogOpen:
                isStarting && !isNewProjectDialogOpen && status === "ready",
            recentProjectName: recentProject
                ? getHandleProjectName(recentProject.handle)
                : null,
            openRecentProject,
            chooseNewProject: () => setIsNewProjectDialogOpen(true),
            canReturnToStart: isStarting,
            returnToStart: () => setIsNewProjectDialogOpen(false),
            unsavedChangesAction: pendingAction?.action ?? null,
            saveAndContinue: async () => {
                if (pendingAction && (await saveProject())) {
                    setPendingAction(null);
                    pendingAction.proceed();
                }
            },
            discardAndContinue: () => {
                if (pendingAction) {
                    setPendingAction(null);
                    pendingAction.proceed();
                }
            },
            cancelUnsavedChanges: () => setPendingAction(null),
            bounceSong,
            isBouncing,
            isBounceDialogOpen,
            setBounceDialogOpen,
            trackPendingRemoval,
            confirmTrackRemoval: () => {
                if (pendingRemovalId) {
                    removeTrack(pendingRemovalId);
                }

                setPendingRemovalId(null);
            },
            cancelTrackRemoval: () => setPendingRemovalId(null),
            cacheClear,
            requestCacheClear: () => setCacheClear("asking"),
            // Once it is clearing there is no going back.
            cancelCacheClear: () =>
                setCacheClear((current) =>
                    current === "asking" ? null : current
                ),
            confirmCacheClear,
            getSampleRate: engine.getSampleRate,
            selectedTrackId: selection.trackId,
            selectedTrackIds: selection.trackIds,
            selectedRegionId: selection.regionId,
            selectedRegionIds: selection.regionIds,
            openEffectIds,
            loop,
            setLoop,
            transportState,
            play: engine.play,
            resume: engine.resume,
            pause: engine.pause,
            stop: engine.stop,
            reset: engine.reset,
            seek: engine.seek,
            requestTrackRemoval,
            copySelection,
            pasteAtPlayhead,
            deleteSelection,
            selectAll,
            splitSelectedRegion,
            hasClipboard: clipboard !== null,
            canCopy: selectedNotes.length > 0 || selection.regionId !== null,
            duplicateTrack: (trackId) => {
                const source = tracks.find(({ id }) => id === trackId);

                if (!source || source.isMaster) {
                    return;
                }

                const duplicate: Track = {
                    ...source,
                    id: createId("track"),
                    name: `${source.name} copy`,
                    regions: [],
                    // Copies, so tweaking one track's effect leaves the other's.
                    effects: source.effects.map((effect) => ({
                        ...effect,
                        id: createId("effect"),
                        values: { ...effect.values },
                    })),
                    instrument: source.instrument && {
                        ...source.instrument,
                        id: createId("instrument"),
                        values: { ...source.instrument.values },
                    },
                    isImporting: false,
                };

                setTracks((current) => {
                    const index = current.findIndex(({ id }) => id === trackId);

                    return [
                        ...current.slice(0, index + 1),
                        duplicate,
                        ...current.slice(index + 1),
                    ];
                });
                setSelection(selectOnly(duplicate.id, null));
            },
            addTrack,
            setTrackOutput,
            routeToNewBus,
            importAudio: (trackId, file) =>
                placeAudio(
                    trackId,
                    async () => file,
                    `Couldn't read "${file.name}" as audio`
                ),
            addLibrarySound: async (sound) => {
                const track = tracks.find(({ id }) => id === selection.trackId);

                if (!track) {
                    setNotice("Select a track to add the sound to");

                    return;
                }

                if (track.isMaster) {
                    setNotice("Regions can't be placed on the master track");

                    return;
                }

                if (track.kind === "bus") {
                    setNotice("Sounds can't go on a bus track");

                    return;
                }

                if (!canHoldRegions(track, "audio")) {
                    setNotice("Sounds can't go on an instrument track");

                    return;
                }

                await placeAudio(
                    track.id,
                    () => loadLibrarySound(sound),
                    `Couldn't load "${sound.name}"`
                );
            },
            previewLibrarySound: (sound) => {
                engine
                    .previewSound(sound.id, () => loadLibrarySound(sound))
                    .catch((error) => {
                        console.warn("Failed to preview sound", error);
                        setNotice(`Couldn't play "${sound.name}"`);
                    });
            },
            previewInstrument: (type) => {
                const definition = getInstrumentDefinition(type);

                engine.previewInstrument(definition).catch((error) => {
                    console.warn("Failed to preview instrument", error);
                    setNotice(`Couldn't play "${definition.name}"`);
                });
            },
            loadLibraryInstrument: (type) => {
                const track = tracks.find(({ id }) => id === selection.trackId);

                if (track?.kind === "instrument") {
                    setTrackInstrument(track.id, type);
                } else {
                    addTrack("instrument", type);
                }
            },
            stopLibraryPreview: engine.stopPreview,
            importAudioFiles: async (files) => {
                if (files.length === 0) {
                    return;
                }

                const position = engine.getPosition();
                const imports = files.map((file) => ({
                    file,
                    trackId: createId("track"),
                    regionId: createId("region"),
                }));

                setNotice(null);
                // Before the master, which always stays last.
                setTracks((current) => [
                    ...current.slice(0, -1),
                    ...imports.map(({ file, trackId }, index) => ({
                        ...createEmptyTrack(
                            trackId,
                            current.length - 1 + index
                        ),
                        name: getAudioName(file),
                        isImporting: true,
                    })),
                    current[current.length - 1],
                ]);
                setSelection(selectOnly(imports[0].trackId, null));

                const isImported = await Promise.all(
                    imports.map(async ({ file, trackId, regionId }) => {
                        try {
                            const { audioId, duration } =
                                await engine.importAudio(file);

                            updateTrack(trackId, () => ({
                                isImporting: false,
                                regions: [
                                    {
                                        kind: "audio",
                                        id: regionId,
                                        audioId,
                                        name: getAudioName(file),
                                        startTime: position,
                                        offset: 0,
                                        duration,
                                        audioDuration: duration,
                                        stretch: 1,
                                    },
                                ],
                            }));

                            return true;
                        } catch (error) {
                            console.warn("Failed to import audio", error);

                            return false;
                        }
                    })
                );
                const failed = imports.filter((_, index) => !isImported[index]);

                if (failed.length === 0) {
                    return;
                }

                const failedIds = new Set(failed.map(({ trackId }) => trackId));
                const firstImported = imports.find(
                    (_, index) => isImported[index]
                );

                setTracks((current) =>
                    current.filter(({ id }) => !failedIds.has(id))
                );
                setSelection((current) =>
                    current.trackIds.some((id) => failedIds.has(id))
                        ? selectOnly(firstImported?.trackId ?? null)
                        : current
                );
                setNotice(
                    failed.length === 1
                        ? `Couldn't read "${failed[0].file.name}" as audio`
                        : `Couldn't read ${failed.length} of the files as audio`
                );
            },
            moveRegions: (regionIds, deltaSeconds, deltaLanes) => {
                const ids = new Set(regionIds);

                setTracks((current) =>
                    shiftRegions(current, ids, deltaSeconds, deltaLanes, false)
                );
                setSelection((current) => {
                    const toTrackId = getFollowingTrackId(
                        tracks,
                        current,
                        deltaLanes
                    );

                    return toTrackId
                        ? {
                              ...current,
                              trackId: toTrackId,
                              trackIds: [toTrackId],
                          }
                        : current;
                });
            },
            copyRegions: (regionIds, deltaSeconds, deltaLanes) => {
                const ids = new Set(regionIds);
                const copyIds = new Map(
                    regionIds.map((id) => [id, createId("region")])
                );

                setTracks((current) =>
                    shiftRegions(
                        current,
                        ids,
                        deltaSeconds,
                        deltaLanes,
                        true,
                        copyIds
                    )
                );
                setSelection((current) => {
                    const toTrackId = getFollowingTrackId(
                        tracks,
                        current,
                        deltaLanes
                    );
                    const mainCopy = current.regionId
                        ? copyIds.get(current.regionId)
                        : undefined;

                    if (!mainCopy) {
                        return current;
                    }

                    return {
                        ...current,
                        ...(toTrackId && {
                            trackId: toTrackId,
                            trackIds: [toTrackId],
                        }),
                        regionId: mainCopy,
                        regionIds: [...copyIds.values()],
                    };
                });
            },
            trimRegions: updateRegions,
            stretchRegions: async (ranges) => {
                const regions = tracks
                    .flatMap((track) => track.regions)
                    .filter(
                        (region): region is AudioRegion =>
                            region.kind === "audio" && ranges.has(region.id)
                    );

                try {
                    await Promise.all(
                        regions.map(({ id, audioId }) =>
                            engine.prepareStretch({
                                audioId,
                                stretch: (ranges.get(id) as StretchRange)
                                    .stretch,
                            })
                        )
                    );
                } catch (error) {
                    console.warn("Failed to stretch audio", error);
                    setNotice("Couldn't stretch that audio");

                    return;
                }

                updateRegions(ranges);
            },
            selectTrack: (trackId, mode = "only") => {
                // Pressing one of the track's controls keeps the notes.
                if (mode !== "keep") {
                    setSelectedNoteKeys([]);
                }

                setSelection((current) => {
                    const isSelected = current.trackIds.includes(trackId);

                    if (mode === "keep" && isSelected) {
                        return current.trackId === trackId
                            ? current
                            : {
                                  ...current,
                                  trackId,
                                  regionId: null,
                                  regionIds: [],
                              };
                    }

                    if (mode === "toggle" && isSelected) {
                        // One track always stays selected.
                        if (current.trackIds.length === 1) {
                            return current;
                        }

                        const trackIds = current.trackIds.filter(
                            (id) => id !== trackId
                        );

                        return current.trackId === trackId
                            ? {
                                  trackId: trackIds[trackIds.length - 1],
                                  regionId: null,
                                  trackIds,
                                  regionIds: [],
                              }
                            : { ...current, trackIds };
                    }

                    if (mode === "toggle") {
                        return {
                            trackId,
                            regionId: null,
                            trackIds: [...current.trackIds, trackId],
                            regionIds: [],
                        };
                    }

                    const anchorIndex = tracks.findIndex(
                        ({ id }) => id === current.trackId
                    );
                    const index = tracks.findIndex(({ id }) => id === trackId);

                    if (
                        mode === "range" &&
                        anchorIndex !== -1 &&
                        index !== -1
                    ) {
                        // In place of whatever was selected, as in a file
                        // list. The track the range starts from stays the
                        // main one, so another Shift+click pivots on it.
                        return {
                            trackId: current.trackId,
                            regionId: null,
                            trackIds: tracks
                                .slice(
                                    Math.min(anchorIndex, index),
                                    Math.max(anchorIndex, index) + 1
                                )
                                .map(({ id }) => id),
                            regionIds: [],
                        };
                    }

                    if (mode === "range") {
                        return selectOnly(trackId);
                    }

                    // A click on the only selected track keeps its region.
                    return current.trackId === trackId &&
                        current.trackIds.length === 1
                        ? current
                        : selectOnly(trackId);
                });
            },
            selectRegions: (regionIds) => {
                setSelectedNoteKeys([]);
                setSelection((current) => ({
                    ...current,
                    regionId: regionIds[0] ?? null,
                    regionIds,
                }));
            },
            selectRegion: (trackId, regionId, mode = "only") => {
                setSelectedNoteKeys([]);
                setSelection((current) => {
                    if (mode !== "toggle" || !regionId) {
                        return selectOnly(trackId, regionId);
                    }

                    if (!current.regionIds.includes(regionId)) {
                        return {
                            trackId,
                            regionId,
                            trackIds: [trackId],
                            regionIds: [...current.regionIds, regionId],
                        };
                    }

                    const regionIds = current.regionIds.filter(
                        (id) => id !== regionId
                    );

                    if (current.regionId !== regionId) {
                        return { ...current, regionIds };
                    }

                    // The last one added becomes the main region instead.
                    const main = regionIds[regionIds.length - 1] ?? null;
                    const mainTrackId =
                        tracks.find(({ regions }) =>
                            regions.some(({ id }) => id === main)
                        )?.id ?? trackId;

                    return {
                        trackId: mainTrackId,
                        regionId: main,
                        trackIds: [mainTrackId],
                        regionIds,
                    };
                });
            },
            setTrackVolume,
            setTrackColor,
            setTrackPan,
            toggleTrackMute,
            renameTrack: (id, name) => {
                const trimmed = name.trim();

                if (trimmed) {
                    updateTrack(id, () => ({ name: trimmed }));
                }
            },
            moveTrack: (trackId, toIndex) =>
                setTracks((current) => {
                    const fromIndex = current.findIndex(
                        ({ id }) => id === trackId
                    );
                    const masterIndex = current.length - 1;
                    const insertAt = Math.min(
                        fromIndex < toIndex ? toIndex - 1 : toIndex,
                        masterIndex - 1
                    );

                    // Dropping a track where it already is changes nothing.
                    if (
                        fromIndex === -1 ||
                        current[fromIndex].isMaster ||
                        insertAt === fromIndex
                    ) {
                        return current;
                    }

                    const reordered = current.filter(
                        ({ id }) => id !== trackId
                    );

                    reordered.splice(insertAt, 0, current[fromIndex]);

                    return reordered;
                }),
            toggleTrackSolo,
            setTrackInstrument,
            setInstrumentValue: (trackId, param, value) =>
                updateTrack(trackId, ({ instrument }) => ({
                    instrument: instrument && {
                        ...instrument,
                        values: { ...instrument.values, [param]: value },
                    },
                })),
            addEffect: (trackId, type) => {
                const effect = createEffectInstance(type);

                updateEffects(trackId, (effects) => [...effects, effect]);

                if (!isShownInEffectsPanel(trackId)) {
                    openEffectWindow(effect.id);
                }
            },
            replaceEffect: (trackId, effectId, type) => {
                const replacement = createEffectInstance(type);

                updateEffects(trackId, (effects) =>
                    effects.map((effect) =>
                        effect.id === effectId ? replacement : effect
                    )
                );
                closeEffectWindow(effectId);

                if (
                    openEffectIds.includes(effectId) ||
                    !isShownInEffectsPanel(trackId)
                ) {
                    openEffectWindow(replacement.id);
                }
            },
            removeEffect: (trackId, effectId) => {
                updateEffects(trackId, (effects) =>
                    effects.filter(({ id }) => id !== effectId)
                );
                closeEffectWindow(effectId);
            },
            moveEffect: (trackId, effectId, toIndex) => {
                const effects =
                    tracks.find(({ id }) => id === trackId)?.effects ?? [];
                const fromIndex = effects.findIndex(
                    ({ id }) => id === effectId
                );

                // Dropping an effect where it already is changes nothing.
                if (
                    fromIndex === -1 ||
                    toIndex === fromIndex ||
                    toIndex === fromIndex + 1
                ) {
                    return;
                }

                updateEffects(trackId, (effects) => {
                    const fromIndex = effects.findIndex(
                        ({ id }) => id === effectId
                    );
                    const reordered = effects.filter(
                        ({ id }) => id !== effectId
                    );

                    reordered.splice(
                        fromIndex < toIndex ? toIndex - 1 : toIndex,
                        0,
                        effects[fromIndex]
                    );

                    return reordered;
                });
            },
            setEffectValue: (trackId, effectId, param, value) =>
                updateEffect(trackId, effectId, ({ values }) => ({
                    values: { ...values, [param]: value },
                })),
            toggleEffectBypass: (trackId, effectId) =>
                updateEffect(trackId, effectId, ({ bypassed }) => ({
                    bypassed: !bypassed,
                })),
            openEffectWindow,
            closeEffectWindow,
            subscribePlayhead: engine.subscribePosition,
            getPlayhead: engine.getPosition,
            getWaveform: engine.getWaveform,
            getRegionPeak: engine.getRegionPeak,
            getEffectProcessor: engine.getEffectProcessor,
            getTrackLevel: engine.getTrackLevel,
            subscribeLibraryPreview: engine.subscribePreview,
            getLibraryPreview: engine.getPreview,
        };
    }, [
        engine,
        tracks,
        toggleBottomPanel,
        toggleKeyboard,
        setTrackVolume,
        setTrackColor,
        setTrackPan,
        toggleTrackMute,
        toggleTrackSolo,
        timelineBars,
        timelineSeconds,
        bpm,
        signature,
        isMetronomeOn,
        isMixerOpen,
        isEffectsPanelOpen,
        isPianoRollOpen,
        selectedNoteKeys,
        pianoRollRequest,
        songKey,
        isKeyboardOpen,
        isLibraryOpen,
        status,
        notice,
        projectName,
        hasUnsavedChanges,
        saveProject,
        saveProjectAs,
        isSaving,
        saveProgress,
        openingProject,
        saveAsName,
        answerSaveAsName,
        openProject,
        openArchive,
        exportArchive,
        newProject,
        isNewProjectDialogOpen,
        createNewProject,
        isStarting,
        recentProject,
        openRecentProject,
        pendingAction,
        bounceSong,
        isBouncing,
        isBounceDialogOpen,
        trackPendingRemoval,
        pendingRemovalId,
        removeTrack,
        requestTrackRemoval,
        cacheClear,
        confirmCacheClear,
        selection,
        openEffectIds,
        loop,
        transportState,
        updateTrack,
        updateRegions,
        placeAudio,
        updateEffects,
        updateEffect,
        openEffectWindow,
        closeEffectWindow,
        clipboard,
        selectedNotes,
        copySelection,
        pasteAtPlayhead,
        deleteSelection,
        selectAll,
        splitSelectedRegion,
        addTrack,
        setTrackOutput,
        routeToNewBus,
        setTrackInstrument,
    ]);

    const [actions] = useState(createDawActions);

    // Before any layout or passive effect, so none calls a stale action.
    useInsertionEffect(() => {
        actions.update(context);
    }, [actions, context]);

    return (
        <DawActionsContext.Provider value={actions.proxy}>
            <DawContext.Provider value={context}>
                {children}
            </DawContext.Provider>
        </DawActionsContext.Provider>
    );
};

/** Hook that exposes the song state and transport controls of the DAW */
export const useDaw = () => {
    const context = useContext(DawContext);

    if (!context) {
        throw new Error("useDaw must be used within a DawProvider");
    }

    return context;
};

/**
 * The DAW's actions, without its state. Unlike `useDaw`, this never changes,
 * so a component using only this re-renders only when its own props change.
 */
export const useDawActions = () => {
    const actions = useContext(DawActionsContext);

    if (!actions) {
        throw new Error("useDawActions must be used within a DawProvider");
    }

    return actions;
};

/**
 * Current playhead position in seconds. This is separate from `useDaw` because
 * it changes every frame and only the components showing it should re-render.
 */
export const usePlayhead = () => {
    const { subscribePlayhead, getPlayhead } = useDaw();

    return useSyncExternalStore(
        subscribePlayhead,
        getPlayhead,
        getServerPlayhead
    );
};

/**
 * The library sound being previewed, if any. Separate from `useDaw`, so only
 * the library re-renders when a preview starts or ends.
 */
export const useLibraryPreview = () => {
    const { subscribeLibraryPreview, getLibraryPreview } = useDaw();

    return useSyncExternalStore(
        subscribeLibraryPreview,
        getLibraryPreview,
        getServerLibraryPreview
    );
};
