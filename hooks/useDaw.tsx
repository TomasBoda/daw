"use client";

import {
    DEFAULT_BPM,
    DEFAULT_PROJECT_NAME,
    MAX_VOLUME_DB,
    MIN_VOLUME_DB,
    NORMALIZE_PEAK_DB,
} from "@/lib/constants";
import { DawEngine, type TransportState } from "@/lib/daw/DawEngine";
import type { EffectProcessor } from "@/lib/daw/effects/effect";
import { createEffectInstance } from "@/lib/daw/effects/registry";
import {
    createProjectArchive,
    ProjectFileError,
    readProjectArchive,
    type Song,
} from "@/lib/daw/project";
import { recallProject, rememberProject } from "@/lib/daw/projectMemory";
import {
    canAccessFile,
    getHandleProjectName,
    getPickedProjectName,
    pickProjectFile,
    requestFileAccess,
    writeAudioFile,
    writeProjectFile,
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
import { clampPan } from "@/lib/daw/mixer";
import {
    clampBpm,
    getSecondsPerBar,
    getTimelineBars,
    type Loop,
} from "@/lib/daw/timeline";
import {
    INITIAL_TRACKS,
    createEmptyTrack,
    createId,
    createNewSongTracks,
    type EffectInstance,
    type Region,
    type RegionRange,
    type StretchRange,
    type Track,
} from "@/lib/daw/tracks";
import {
    createContext,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from "react";

export type DawStatus = "loading" | "ready" | "error";

type DawContextType = {
    tracks: Track[];
    timelineBars: number;
    timelineSeconds: number;
    bpm: number;
    /** Out-of-range values are moved to the nearest tempo allowed. */
    setBpm: (bpm: number) => void;
    isMetronomeOn: boolean;
    toggleMetronome: () => void;
    isMixerOpen: boolean;
    toggleMixer: () => void;
    /** The panel that shows every effect of the selected track side by side. */
    isEffectsPanelOpen: boolean;
    toggleEffectsPanel: () => void;
    /** The sound library, left of the track headers. */
    isLibraryOpen: boolean;
    toggleLibrary: () => void;
    status: DawStatus;
    /** A short-lived message about an action that could not be completed. */
    notice: string | null;
    projectName: string;
    hasUnsavedChanges: boolean;
    /** Saves over the current file, or asks where if it has never been saved. */
    saveProject: () => void;
    saveProjectAs: () => void;
    /** True while a save writes, after any file picker has closed. */
    isSaving: boolean;
    openProject: () => void;
    /** Starts an empty project, asking first if there are unsaved changes. */
    newProject: () => void;
    /**
     * The last open project's name while the browser needs a click to open
     * its file again, as it usually does after a reload.
     */
    projectToReopen: string | null;
    /** Asks for the file and opens it, or starts empty if refused or gone. */
    reopenProject: () => void;
    declineReopenProject: () => void;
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
    /** Open effect windows, from the back of the stack to the front. */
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
    addTrack: () => void;
    /**
     * Adds a track right below with the same settings and effects but no
     * regions, and selects it.
     */
    duplicateTrack: (trackId: string) => void;
    /** Deletes a track, asking first if it has regions. */
    requestTrackRemoval: (trackId: string) => void;
    /** The Edit menu and its shortcuts. Each returns whether it applied. */
    copySelectedRegion: () => boolean;
    pasteAtPlayhead: () => boolean;
    deleteSelection: () => boolean;
    splitSelectedRegion: () => void;
    hasCopiedRegion: boolean;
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
    /** Opens an effect's window, or brings it to the front if already open. */
    openEffectWindow: (effectId: string) => void;
    closeEffectWindow: (effectId: string) => void;
    subscribePlayhead: (listener: () => void) => () => void;
    getPlayhead: () => number;
    getWaveform: (audioId: string) => string | undefined;
    getEffectProcessor: (effectId: string) => EffectProcessor | undefined;
    getTrackLevel: (trackId: string) => number;
    subscribeLibraryPreview: (listener: () => void) => () => void;
    getLibraryPreview: () => PreviewState | null;
};

type BottomPanel = "mixer" | "effects";

/**
 * How a press on a track changes the selection. "only" selects just that
 * track, "toggle" adds it or takes it out, as Cmd+click does, and "keep" leaves
 * a selection that already holds it, so a control can change every track in it.
 */
export type TrackSelectMode = "only" | "toggle" | "keep";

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

interface PendingAction {
    /** Finishes the sentence "…if you … without saving". */
    action: string;
    proceed: () => void;
}

interface DawProviderProps {
    children: ReactNode;
}

const NOTICE_DURATION = 4000;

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

const isTextEntry = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    (target.isContentEditable ||
        target.matches("textarea, input:not([type=range]):not([type=file])"));

export const DawProvider = ({ children }: DawProviderProps) => {
    const [engine] = useState(() => new DawEngine());
    const [tracks, setTracks] = useState(INITIAL_TRACKS);
    const [status, setStatus] = useState<DawStatus>("loading");
    const [notice, setNotice] = useState<string | null>(null);
    const [selection, setSelection] = useState<Selection>(selectOnly(null));
    const [openEffectIds, setOpenEffectIds] = useState<string[]>([]);
    const [loop, setLoop] = useState<Loop | null>(null);
    const [bpm, setBpm] = useState(DEFAULT_BPM);
    const [isMetronomeOn, setIsMetronomeOn] = useState(false);
    // Only one panel fits below the tracks, so opening one closes the other.
    const [bottomPanel, setBottomPanel] = useState<BottomPanel | null>(null);
    const isMixerOpen = bottomPanel === "mixer";
    const isEffectsPanelOpen = bottomPanel === "effects";
    const [isLibraryOpen, setIsLibraryOpen] = useState(false);
    const [copiedRegion, setCopiedRegion] = useState<Region | null>(null);
    const [projectName, setProjectName] = useState(DEFAULT_PROJECT_NAME);
    /** The song as last saved or opened, which edits are compared against. */
    const [savedSong, setSavedSong] = useState<Song | null>(null);
    const projectHandle = useRef<FileSystemFileHandle | null>(null);
    /** Browsers refuse a second file picker while one is open. */
    const isProjectTaskRunning = useRef(false);
    const [isBouncing, setIsBouncing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [projectToReopen, setProjectToReopen] =
        useState<FileSystemFileHandle | null>(null);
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
    const timelineBars = getTimelineBars(tracks, bpm, loop);
    const timelineSeconds = timelineBars * getSecondsPerBar(bpm);

    const hasUnsavedChanges =
        savedSong !== null &&
        (savedSong.tracks !== tracks ||
            savedSong.loop !== loop ||
            savedSong.bpm !== bpm);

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

    /** Changes regions on any track, leaving the rest of each one as it is. */
    const updateRegions = useCallback(
        (changes: Map<string, Partial<Region>>) =>
            setTracks((current) =>
                current.map((track) =>
                    track.regions.some(({ id }) => changes.has(id))
                        ? {
                              ...track,
                              regions: track.regions.map((region) => {
                                  const change = changes.get(region.id);

                                  return change
                                      ? { ...region, ...change }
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
            const audioId = createId("audio");
            const regionId = createId("region");
            const position = engine.getPosition();

            setNotice(null);
            updateTrack(trackId, () => ({ isImporting: true }));

            try {
                const file = await loadFile();
                const duration = await engine.importAudio(audioId, file);

                updateTrack(trackId, ({ regions }) => ({
                    isImporting: false,
                    regions: [
                        ...regions,
                        {
                            id: regionId,
                            audioId,
                            name: getAudioName(file),
                            startTime: findFreeStart(
                                regions,
                                position,
                                duration
                            ),
                            audioOffset: 0,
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
            const effectIds = new Set(track.effects.map(({ id }) => id));

            setTracks((current) => current.filter(({ id }) => id !== trackId));
            setOpenEffectIds((current) =>
                current.filter((id) => !effectIds.has(id))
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

    /** Copies the selected region. Returns whether there was one to copy. */
    const copySelectedRegion = useCallback(() => {
        const region = tracks
            .flatMap(({ regions }) => regions)
            .find(({ id }) => id === selection.regionId);

        if (region) {
            setCopiedRegion(region);
        }

        return region !== undefined;
    }, [tracks, selection]);

    /**
     * Pastes the copied region into the selected track at the playhead.
     * Returns whether there was something to paste and somewhere to put it.
     */
    const pasteAtPlayhead = useCallback(() => {
        const track = tracks.find(({ id }) => id === selection.trackId);

        if (!copiedRegion || !track) {
            return false;
        }

        if (track.isMaster) {
            setNotice("Regions can't be placed on the master track");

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
    }, [engine, tracks, selection, copiedRegion, copyRegion]);

    /**
     * Deletes the selected region, or else the selected track. Returns whether
     * anything was selected.
     */
    const deleteSelection = useCallback(() => {
        const track = tracks.find(({ id }) => id === selection.trackId);

        if (!track) {
            return false;
        }

        if (selection.regionIds.length > 0) {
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
    }, [tracks, selection, requestTrackRemoval]);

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
            const halves = splitRegion(region, time, createId("region"));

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
    }, [engine, tracks, selection]);

    /** Resolves with whether the project was saved, not cancelled or failed. */
    const saveTo = useCallback(
        async (handle: FileSystemFileHandle | null) => {
            if (isProjectTaskRunning.current || status !== "ready") {
                return false;
            }

            isProjectTaskRunning.current = true;

            const song = { tracks, loop, bpm };

            try {
                const saved = await writeProjectFile(
                    () => {
                        // Only once a file is chosen, so it never covers the
                        // browser's save picker.
                        setIsSaving(true);

                        return createProjectArchive(song, engine.getAudioFile);
                    },
                    projectName,
                    handle
                );

                if (!saved) {
                    return false;
                }

                projectHandle.current = saved.handle;
                setProjectName(saved.name);
                setSavedSong(song);
                setNotice(null);
                rememberProject(
                    saved.handle
                        ? { kind: "file", handle: saved.handle }
                        : { kind: "new" }
                );

                return true;
            } catch (error) {
                console.warn("Failed to save project", error);
                setNotice(`Couldn't save "${projectName}"`);

                return false;
            } finally {
                setIsSaving(false);
                isProjectTaskRunning.current = false;
            }
        },
        [engine, tracks, loop, bpm, status, projectName]
    );

    const saveProject = useCallback(
        () => saveTo(projectHandle.current),
        [saveTo]
    );
    const saveProjectAs = useCallback(() => saveTo(null), [saveTo]);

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
                        setIsBouncing(true);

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
                    settings.format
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
        (song: Song, name: string, handle: FileSystemFileHandle | null) => {
            setTracks(song.tracks);
            setLoop(song.loop);
            setBpm(song.bpm);
            setSavedSong(song);
            setProjectName(name);
            projectHandle.current = handle;
            // The first track starts selected, so its keys and panels work.
            setSelection(
                selectOnly(
                    song.tracks.find(({ isMaster }) => !isMaster)?.id ?? null
                )
            );
            setOpenEffectIds([]);
            // Its audio belongs to the project that was just closed.
            setCopiedRegion(null);
        },
        []
    );

    /** Replaces the whole song with a project, once its audio has decoded. */
    const loadProject = useCallback(
        async (picked: PickedProjectFile, signal?: AbortSignal) => {
            const project = await readProjectArchive(picked.file);

            await engine.replaceAudio(
                project.audioFiles,
                signal,
                project.tracks.flatMap(({ regions }) => regions)
            );

            replaceSong(
                {
                    tracks: project.tracks,
                    loop: project.loop,
                    bpm: project.bpm,
                },
                getPickedProjectName(picked),
                picked.handle
            );
            setStatus("ready");

            if (project.skippedEffects.length > 0) {
                setNotice(
                    `Skipped unknown effects: ${project.skippedEffects.join(", ")}`
                );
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

    const openPickedProject = useCallback(
        async (picked: PickedProjectFile) => {
            if (isProjectTaskRunning.current) {
                return;
            }

            isProjectTaskRunning.current = true;
            setStatus("loading");
            setNotice(null);

            try {
                await loadProject(picked);
                rememberProject(
                    picked.handle
                        ? { kind: "file", handle: picked.handle }
                        : { kind: "new" }
                );
            } catch (error) {
                console.warn("Failed to open project", error);
                setNotice(
                    error instanceof ProjectFileError
                        ? error.message
                        : "Couldn't open that project"
                );
                // The song that was open is still there, untouched.
                setStatus("ready");
            } finally {
                isProjectTaskRunning.current = false;
            }
        },
        [loadProject]
    );

    const openProject = useCallback(async () => {
        if (isProjectTaskRunning.current || status !== "ready") {
            return;
        }

        isProjectTaskRunning.current = true;

        let picked: PickedProjectFile | null = null;

        try {
            picked = await pickProjectFile();
        } catch (error) {
            console.warn("Failed to pick a project", error);
            setNotice("Couldn't open that project");
        } finally {
            isProjectTaskRunning.current = false;
        }

        if (picked) {
            const chosen = picked;

            // Asked after picking, since the file picker has to open straight
            // from the user's click.
            proceedPastUnsavedChanges(
                `open "${getPickedProjectName(chosen)}"`,
                () => openPickedProject(chosen)
            );
        }
    }, [status, proceedPastUnsavedChanges, openPickedProject]);

    /** Swaps in a new, empty project: one track, then the master. */
    const replaceWithNewSong = useCallback(
        async (signal?: AbortSignal) => {
            await engine.replaceAudio(new Map(), signal);
            replaceSong(
                { tracks: createNewSongTracks(), loop: null, bpm: DEFAULT_BPM },
                DEFAULT_PROJECT_NAME,
                null
            );
            setStatus("ready");
            rememberProject({ kind: "new" });
        },
        [engine, replaceSong]
    );

    const startNewProject = useCallback(async () => {
        if (isProjectTaskRunning.current) {
            return;
        }

        isProjectTaskRunning.current = true;

        try {
            await replaceWithNewSong();
            setNotice(null);
        } finally {
            isProjectTaskRunning.current = false;
        }
    }, [replaceWithNewSong]);

    /**
     * Opens the project that was open before a reload. A file that was moved,
     * deleted or can no longer be read leaves a new, empty project instead.
     */
    const openRememberedFile = useCallback(
        async (handle: FileSystemFileHandle, signal?: AbortSignal) => {
            try {
                const file = await handle.getFile();

                await loadProject({ file, handle }, signal);
            } catch (error) {
                if (signal?.aborted) {
                    return;
                }

                console.warn("Couldn't reopen the last project", error);
                await replaceWithNewSong(signal);
                setNotice(
                    `Couldn't open "${getHandleProjectName(handle)}" again, so this is a new project`
                );
            }
        },
        [loadProject, replaceWithNewSong]
    );

    const newProject = useCallback(() => {
        if (isProjectTaskRunning.current || status !== "ready") {
            return;
        }

        proceedPastUnsavedChanges("start a new project", startNewProject);
    }, [status, proceedPastUnsavedChanges, startNewProject]);

    // Opens what was open before the reload, or a new project.
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;

        const start = async () => {
            const remembered = await recallProject();

            signal.throwIfAborted();

            if (remembered?.kind !== "file") {
                await replaceWithNewSong(signal);

                return;
            }

            const canOpen = await canAccessFile(remembered.handle);

            signal.throwIfAborted();

            if (canOpen) {
                await openRememberedFile(remembered.handle, signal);
            } else {
                // Asking for the file again needs a click.
                setProjectToReopen(remembered.handle);
            }
        };

        start()
            .catch(async (error: unknown) => {
                if (signal.aborted) {
                    return;
                }

                console.warn("Couldn't reopen the last project", error);
                await replaceWithNewSong(signal);
            })
            .catch((error: unknown) => {
                if (!signal.aborted) {
                    console.error("Failed to start a new project", error);
                    setStatus("error");
                }
            });

        return () => {
            controller.abort();
            engine.unload();
        };
    }, [engine, loadProject, replaceWithNewSong, openRememberedFile]);

    useEffect(() => {
        engine.syncTracks(tracks, timelineSeconds);
    }, [engine, tracks, timelineSeconds]);

    useEffect(() => {
        engine.setBpm(bpm);
    }, [engine, bpm]);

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
                projectToReopen !== null ||
                isBounceDialogOpen ||
                pendingRemovalId !== null ||
                pendingAction !== null;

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
                    if (copySelectedRegion()) {
                        event.preventDefault();
                    }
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
        openProject,
        requestTrackRemoval,
        isBounceDialogOpen,
        pendingRemovalId,
        pendingAction,
        isSaving,
        projectToReopen,
        toggleBottomPanel,
        toggleTrackMute,
        toggleTrackSolo,
        copySelectedRegion,
        pasteAtPlayhead,
        deleteSelection,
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
            isMetronomeOn,
            toggleMetronome: () => setIsMetronomeOn((current) => !current),
            isMixerOpen,
            toggleMixer: () => toggleBottomPanel("mixer"),
            isEffectsPanelOpen,
            toggleEffectsPanel: () => toggleBottomPanel("effects"),
            isLibraryOpen,
            toggleLibrary: () => setIsLibraryOpen((current) => !current),
            status,
            notice,
            projectName,
            hasUnsavedChanges,
            saveProject,
            saveProjectAs,
            isSaving,
            openProject,
            newProject,
            projectToReopen: projectToReopen
                ? getHandleProjectName(projectToReopen)
                : null,
            reopenProject: async () => {
                const handle = projectToReopen;

                setProjectToReopen(null);

                if (!handle) {
                    return;
                }

                // Straight from the click, which the browser's prompt needs.
                const isGranted = await requestFileAccess(handle).catch(
                    () => false
                );

                if (isGranted) {
                    await openRememberedFile(handle);
                } else {
                    await replaceWithNewSong();
                }
            },
            declineReopenProject: () => {
                setProjectToReopen(null);
                replaceWithNewSong();
            },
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
            copySelectedRegion,
            pasteAtPlayhead,
            deleteSelection,
            splitSelectedRegion,
            hasCopiedRegion: copiedRegion !== null,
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
            addTrack: () => {
                const id = createId("track");

                // Inserted before the master, which always stays last.
                setTracks((current) => [
                    ...current.slice(0, -1),
                    createEmptyTrack(id, current.length - 1),
                    current[current.length - 1],
                ]);
                setSelection(selectOnly(id, null));
            },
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
            stopLibraryPreview: engine.stopPreview,
            importAudioFiles: async (files) => {
                if (files.length === 0) {
                    return;
                }

                const position = engine.getPosition();
                const imports = files.map((file) => ({
                    file,
                    trackId: createId("track"),
                    audioId: createId("audio"),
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
                    imports.map(
                        async ({ file, trackId, audioId, regionId }) => {
                            try {
                                const duration = await engine.importAudio(
                                    audioId,
                                    file
                                );

                                updateTrack(trackId, () => ({
                                    isImporting: false,
                                    regions: [
                                        {
                                            id: regionId,
                                            audioId,
                                            name: getAudioName(file),
                                            startTime: position,
                                            audioOffset: 0,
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
                        }
                    )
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
                    .filter(({ id }) => ranges.has(id));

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
            selectTrack: (trackId, mode = "only") =>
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

                    // A click on the only selected track keeps its region.
                    return current.trackId === trackId &&
                        current.trackIds.length === 1
                        ? current
                        : selectOnly(trackId);
                }),
            selectRegions: (regionIds) =>
                setSelection((current) => ({
                    ...current,
                    regionId: regionIds[0] ?? null,
                    regionIds,
                })),
            selectRegion: (trackId, regionId, mode = "only") =>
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
                }),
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
            getEffectProcessor: engine.getEffectProcessor,
            getTrackLevel: engine.getTrackLevel,
            subscribeLibraryPreview: engine.subscribePreview,
            getLibraryPreview: engine.getPreview,
        };
    }, [
        engine,
        tracks,
        toggleBottomPanel,
        setTrackVolume,
        setTrackColor,
        setTrackPan,
        toggleTrackMute,
        toggleTrackSolo,
        timelineBars,
        timelineSeconds,
        bpm,
        isMetronomeOn,
        isMixerOpen,
        isEffectsPanelOpen,
        isLibraryOpen,
        status,
        notice,
        projectName,
        hasUnsavedChanges,
        saveProject,
        saveProjectAs,
        isSaving,
        openProject,
        newProject,
        projectToReopen,
        openRememberedFile,
        replaceWithNewSong,
        pendingAction,
        bounceSong,
        isBouncing,
        isBounceDialogOpen,
        trackPendingRemoval,
        pendingRemovalId,
        removeTrack,
        requestTrackRemoval,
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
        copiedRegion,
        copySelectedRegion,
        pasteAtPlayhead,
        deleteSelection,
        splitSelectedRegion,
    ]);

    return (
        <DawContext.Provider value={context}>{children}</DawContext.Provider>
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
