"use client";

import { DawEngine, type TransportState } from "@/lib/daw/DawEngine";
import type { EffectProcessor } from "@/lib/daw/effects/effect";
import { createEffectInstance } from "@/lib/daw/effects/registry";
import {
    createProjectArchive,
    ProjectFileError,
    readProjectArchive,
    type Song,
} from "@/lib/daw/project";
import {
    getPickedProjectName,
    pickProjectFile,
    writeAudioFile,
    writeProjectFile,
} from "@/lib/daw/projectFiles";
import { encodeAudio, type AudioFormat } from "@/lib/daw/audioEncoding";
import { getSongEnd } from "@/lib/daw/bounce";
import { findFreeStart, isRangeFree } from "@/lib/daw/regions";
import {
    clampBpm,
    clampPan,
    DEFAULT_BPM,
    getSecondsPerBar,
    getTimelineBars,
    type Loop,
} from "@/lib/daw/timeline";
import {
    BAKED_IN_LOOPS,
    BAKED_IN_TRACKS,
    createEmptyTrack,
    createId,
    type EffectInstance,
    type Region,
    type RegionRange,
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
    status: DawStatus;
    /** A short-lived message about an action that could not be completed. */
    notice: string | null;
    projectName: string;
    hasUnsavedChanges: boolean;
    /** Saves over the current file, or asks where if it has never been saved. */
    saveProject: () => void;
    saveProjectAs: () => void;
    openProject: () => void;
    /** Renders the whole song as heard and saves it as an audio file. */
    bounceSong: (format: AudioFormat) => void;
    isBouncing: boolean;
    selectedTrackId: string | null;
    selectedRegionId: string | null;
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
    importAudio: (trackId: string, file: File) => Promise<void>;
    moveRegion: (
        regionId: string,
        toTrackId: string,
        startTime: number
    ) => void;
    copyRegion: (source: Region, toTrackId: string, startTime: number) => void;
    trimRegion: (trackId: string, regionId: string, range: RegionRange) => void;
    selectTrack: (trackId: string) => void;
    selectRegion: (trackId: string, regionId: string | null) => void;
    setTrackVolume: (id: string, volume: number) => void;
    /** Out-of-range values move to the nearest side. */
    setTrackPan: (id: string, pan: number) => void;
    toggleTrackMute: (id: string) => void;
    toggleTrackSolo: (id: string) => void;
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
};

type BottomPanel = "mixer" | "effects";

interface Selection {
    trackId: string | null;
    /** When set, this region is always on the selected track. */
    regionId: string | null;
}

const DawContext = createContext<DawContextType | undefined>(undefined);

interface DawProviderProps {
    children: ReactNode;
}

const NOTICE_DURATION = 4000;
const DEFAULT_PROJECT_NAME = "Untitled";

const getServerPlayhead = () => 0;
const getServerTransportState = (): TransportState => "stopped";

const isTextEntry = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    (target.isContentEditable ||
        target.matches("textarea, input:not([type=range]):not([type=file])"));

export const DawProvider = ({ children }: DawProviderProps) => {
    const [engine] = useState(() => new DawEngine());
    const [tracks, setTracks] = useState(BAKED_IN_TRACKS);
    const [status, setStatus] = useState<DawStatus>("loading");
    const [notice, setNotice] = useState<string | null>(null);
    const [selection, setSelection] = useState<Selection>({
        trackId: null,
        regionId: null,
    });
    const [openEffectIds, setOpenEffectIds] = useState<string[]>([]);
    const [loop, setLoop] = useState<Loop | null>(null);
    const [bpm, setBpm] = useState(DEFAULT_BPM);
    const [isMetronomeOn, setIsMetronomeOn] = useState(false);
    // Only one panel fits below the tracks, so opening one closes the other.
    const [bottomPanel, setBottomPanel] = useState<BottomPanel | null>("mixer");
    const isMixerOpen = bottomPanel === "mixer";
    const isEffectsPanelOpen = bottomPanel === "effects";
    const copiedRegion = useRef<Region | null>(null);
    const [projectName, setProjectName] = useState(DEFAULT_PROJECT_NAME);
    /** The song as last saved or opened, which edits are compared against. */
    const [savedSong, setSavedSong] = useState<Song | null>(null);
    const projectHandle = useRef<FileSystemFileHandle | null>(null);
    /** Browsers refuse a second file picker while one is open. */
    const isProjectTaskRunning = useRef(false);
    const [isBouncing, setIsBouncing] = useState(false);
    const timelineBars = getTimelineBars(tracks, bpm, loop);
    const timelineSeconds = timelineBars * getSecondsPerBar(bpm);

    // The baked-in song only exists once its audio has loaded.
    if (status === "ready" && !savedSong) {
        setSavedSong({ tracks, loop, bpm });
    }

    const hasUnsavedChanges =
        savedSong !== null &&
        (savedSong.tracks !== tracks ||
            savedSong.loop !== loop ||
            savedSong.bpm !== bpm);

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
            setSelection({ trackId: toTrackId, regionId: copy.id });
        },
        [updateTrack]
    );

    const saveTo = useCallback(
        async (handle: FileSystemFileHandle | null) => {
            if (isProjectTaskRunning.current || status !== "ready") {
                return;
            }

            isProjectTaskRunning.current = true;

            const song = { tracks, loop, bpm };

            try {
                const saved = await writeProjectFile(
                    () => createProjectArchive(song, engine.getAudioFile),
                    projectName,
                    handle
                );

                if (saved) {
                    projectHandle.current = saved.handle;
                    setProjectName(saved.name);
                    setSavedSong(song);
                    setNotice(null);
                }
            } catch (error) {
                console.warn("Failed to save project", error);
                setNotice(`Couldn't save "${projectName}"`);
            } finally {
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
        async (format: AudioFormat) => {
            if (isProjectTaskRunning.current || status !== "ready") {
                return;
            }

            if (getSongEnd(tracks) === 0) {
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

                        const audio = await engine.bounce(song);

                        if (!audio) {
                            throw new Error("The song has no audio");
                        }

                        return encodeAudio(audio, format);
                    },
                    projectName,
                    format
                );
            } catch (error) {
                console.warn("Failed to bounce the song", error);
                setNotice(`Couldn't bounce "${projectName}"`);
            } finally {
                setIsBouncing(false);
                isProjectTaskRunning.current = false;
            }
        },
        [engine, tracks, status, projectName]
    );

    const openProject = useCallback(async () => {
        if (isProjectTaskRunning.current || status !== "ready") {
            return;
        }

        isProjectTaskRunning.current = true;

        let isLoading = false;

        try {
            const picked = await pickProjectFile();

            if (!picked) {
                return;
            }

            // Asked after picking, since a dialog would use up the user gesture
            // that the file picker needs.
            if (
                hasUnsavedChanges &&
                !window.confirm(
                    `Discard unsaved changes to "${projectName}" and open "${getPickedProjectName(picked)}"?`
                )
            ) {
                return;
            }

            isLoading = true;
            setStatus("loading");
            setNotice(null);

            const project = await readProjectArchive(picked.file);

            await engine.replaceAudio(project.audioFiles);

            setTracks(project.tracks);
            setLoop(project.loop);
            setBpm(project.bpm);
            setSavedSong({
                tracks: project.tracks,
                loop: project.loop,
                bpm: project.bpm,
            });
            setProjectName(getPickedProjectName(picked));
            projectHandle.current = picked.handle;
            setSelection({ trackId: null, regionId: null });
            setOpenEffectIds([]);
            // Its audio belongs to the project that was just closed.
            copiedRegion.current = null;
            setStatus("ready");

            if (project.skippedEffects.length > 0) {
                setNotice(
                    `Skipped unknown effects: ${project.skippedEffects.join(", ")}`
                );
            }
        } catch (error) {
            console.warn("Failed to open project", error);
            setNotice(
                error instanceof ProjectFileError
                    ? error.message
                    : "Couldn't open that project"
            );

            if (isLoading) {
                setStatus("ready");
            }
        } finally {
            isProjectTaskRunning.current = false;
        }
    }, [engine, status, hasUnsavedChanges, projectName]);

    useEffect(() => {
        let isCancelled = false;

        engine
            .load(BAKED_IN_LOOPS)
            .then((durations) => {
                if (isCancelled) {
                    return;
                }

                setTracks((current) =>
                    current.map((track) => {
                        const loop = BAKED_IN_LOOPS.find(
                            ({ trackId }) => trackId === track.id
                        );

                        if (!loop) {
                            return track;
                        }

                        const region: Region = {
                            id: loop.audioId,
                            audioId: loop.audioId,
                            name: loop.name,
                            startTime: 0,
                            audioOffset: 0,
                            duration: durations[loop.audioId],
                            audioDuration: durations[loop.audioId],
                        };

                        return { ...track, regions: [region] };
                    })
                );
                setStatus("ready");
            })
            .catch((error: unknown) => {
                if (!isCancelled) {
                    console.error("Failed to load audio", error);
                    setStatus("error");
                }
            });

        return () => {
            isCancelled = true;
            engine.unload();
        };
    }, [engine]);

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
        const copySelectedRegion = (event: KeyboardEvent) => {
            const region = tracks
                .flatMap(({ regions }) => regions)
                .find(({ id }) => id === selection.regionId);

            if (region) {
                event.preventDefault();
                copiedRegion.current = region;
            }
        };

        const pasteAtPlayhead = (event: KeyboardEvent) => {
            const copied = copiedRegion.current;
            const track = tracks.find(({ id }) => id === selection.trackId);

            if (!copied || !track) {
                return;
            }

            event.preventDefault();

            if (track.isMaster) {
                setNotice("Regions can't be placed on the master track");

                return;
            }

            const startTime = engine.getPosition();

            if (!isRangeFree(track.regions, startTime, copied.duration)) {
                setNotice("Can't paste here: it would overlap another region");

                return;
            }

            copyRegion(copied, track.id, startTime);
            setNotice(null);
        };

        const deleteSelectedRegion = (event: KeyboardEvent) => {
            const { trackId, regionId } = selection;

            if (!trackId || !regionId) {
                return;
            }

            event.preventDefault();
            updateTrack(trackId, ({ regions }) => ({
                regions: regions.filter(({ id }) => id !== regionId),
            }));
            setSelection({ trackId, regionId: null });
        };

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

            if (
                event.repeat ||
                (isTextEntry(event.target) && !isProjectShortcut)
            ) {
                return;
            }

            if (isCommand) {
                if (key === "c") {
                    copySelectedRegion(event);
                } else if (key === "v") {
                    pasteAtPlayhead(event);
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
                }
            } else if (key === "backspace" || key === "delete") {
                deleteSelectedRegion(event);
            } else if (key === " ") {
                togglePlayback(event);
            } else if (key === "enter") {
                goToStart(event);
            } else if (key === "k") {
                setIsMetronomeOn((current) => !current);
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
    ]);

    const context = useMemo<DawContextType>(() => {
        // The panel already shows these, so a new window would only cover it.
        const isShownInEffectsPanel = (trackId: string) =>
            isEffectsPanelOpen && selection.trackId === trackId;

        const toggleBottomPanel = (panel: BottomPanel) =>
            setBottomPanel((current) => (current === panel ? null : panel));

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
            status,
            notice,
            projectName,
            hasUnsavedChanges,
            saveProject,
            saveProjectAs,
            openProject,
            bounceSong,
            isBouncing,
            selectedTrackId: selection.trackId,
            selectedRegionId: selection.regionId,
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
            addTrack: () => {
                const id = createId("track");

                // Inserted before the master, which always stays last.
                setTracks((current) => [
                    ...current.slice(0, -1),
                    createEmptyTrack(id, current.length - 1),
                    current[current.length - 1],
                ]);
                setSelection({ trackId: id, regionId: null });
            },
            importAudio: async (trackId, file) => {
                const audioId = createId("audio");
                const regionId = createId("region");
                const position = engine.getPosition();

                setNotice(null);
                updateTrack(trackId, () => ({ isImporting: true }));

                try {
                    const duration = await engine.importAudio(audioId, file);

                    updateTrack(trackId, ({ regions }) => ({
                        isImporting: false,
                        regions: [
                            ...regions,
                            {
                                id: regionId,
                                audioId,
                                name: file.name.replace(/\.[^.]+$/, ""),
                                startTime: findFreeStart(
                                    regions,
                                    position,
                                    duration
                                ),
                                audioOffset: 0,
                                duration,
                                audioDuration: duration,
                            },
                        ],
                    }));
                } catch (error) {
                    console.warn("Failed to import audio", error);
                    updateTrack(trackId, () => ({ isImporting: false }));
                    setNotice(`Couldn't read "${file.name}" as audio`);
                }
            },
            moveRegion: (regionId, toTrackId, startTime) => {
                setTracks((current) => {
                    const moved = current
                        .flatMap(({ regions }) => regions)
                        .find(({ id }) => id === regionId);

                    if (!moved) {
                        return current;
                    }

                    return current.map((track) => {
                        const regions = track.regions.filter(
                            ({ id }) => id !== regionId
                        );

                        return {
                            ...track,
                            regions:
                                track.id === toTrackId
                                    ? [...regions, { ...moved, startTime }]
                                    : regions,
                        };
                    });
                });
                setSelection({ trackId: toTrackId, regionId });
            },
            copyRegion,
            trimRegion: (trackId, regionId, range) =>
                updateTrack(trackId, ({ regions }) => ({
                    regions: regions.map((region) =>
                        region.id === regionId
                            ? { ...region, ...range }
                            : region
                    ),
                })),
            selectTrack: (trackId) =>
                setSelection((current) =>
                    current.trackId === trackId
                        ? current
                        : { trackId, regionId: null }
                ),
            selectRegion: (trackId, regionId) =>
                setSelection({ trackId, regionId }),
            setTrackVolume: (id, volume) => updateTrack(id, () => ({ volume })),
            setTrackPan: (id, pan) =>
                updateTrack(id, () => ({ pan: clampPan(pan) })),
            toggleTrackMute: (id) =>
                updateTrack(id, ({ muted }) => ({ muted: !muted })),
            renameTrack: (id, name) => {
                const trimmed = name.trim();

                if (trimmed) {
                    updateTrack(id, () => ({ name: trimmed }));
                }
            },
            toggleTrackSolo: (id) =>
                updateTrack(id, ({ soloed }) => ({ soloed: !soloed })),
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
            moveEffect: (trackId, effectId, toIndex) =>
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
                }),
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
        };
    }, [
        engine,
        tracks,
        timelineBars,
        timelineSeconds,
        bpm,
        isMetronomeOn,
        isMixerOpen,
        isEffectsPanelOpen,
        status,
        notice,
        projectName,
        hasUnsavedChanges,
        saveProject,
        saveProjectAs,
        openProject,
        bounceSong,
        isBouncing,
        selection,
        openEffectIds,
        loop,
        transportState,
        updateTrack,
        updateEffects,
        updateEffect,
        openEffectWindow,
        closeEffectWindow,
        copyRegion,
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
