import {
    strFromU8,
    strToU8,
    unzipSync,
    zipSync,
    type Unzipped,
    type Zippable,
} from "fflate";
import {
    DEFAULT_BPM,
    MASTER_TRACK_ID,
    MAX_BPM,
    MAX_PAN,
    MAX_STRETCH,
    MIN_BPM,
    MIN_PAN,
    MIN_STRETCH,
} from "../constants";
import { EFFECTS, restoreEffectInstance } from "./effects/registry";
import {
    DEFAULT_INSTRUMENT_TYPE,
    INSTRUMENTS,
    restoreInstrumentInstance,
} from "./instruments/registry";
import { createNote, HIGHEST_PITCH, LOWEST_PITCH } from "./midi";
import type { Loop } from "./timeline";
import {
    createId,
    type EffectInstance,
    getRegionTrackKind,
    type InstrumentInstance,
    type MidiNote,
    type Region,
    type Track,
    type TrackKind,
} from "./tracks";

/**
 * A project is one zip file, so it can be saved from any browser and moved
 * around whole. Inside are `project.json` and an `audio` folder holding the
 * original files that `project.json` refers to by relative path.
 *
 * IDs are left out of the file and created afresh on open. They only count up
 * within a session, so saved ones would collide with those made later.
 */
const MANIFEST_PATH = "project.json";
const FORMAT_NAME = "daw-project";
/** 2 added instrument tracks, 3 MIDI regions. */
const FORMAT_VERSION = 3;

export interface Song {
    tracks: Track[];
    loop: Loop | null;
    bpm: number;
}

export interface OpenedProject extends Song {
    audioFiles: Map<string, File>;
    /** Effects in the file that this version of the app doesn't have. */
    skippedEffects: string[];
    /**
     * Instruments in the file that this version of the app doesn't have.
     * Their tracks play the default instrument instead.
     */
    skippedInstruments: string[];
}

/** A problem with a project file, with a message fit to show the user. */
export class ProjectFileError extends Error {}

/** Case-insensitive, because the archive may be unpacked on such a disk. */
const getUniqueAudioPath = (fileName: string, archive: Zippable) => {
    const takenPaths = new Set(
        Object.keys(archive).map((path) => path.toLowerCase())
    );
    const baseName = fileName.split("/").pop() as string;
    const extensionStart = baseName.lastIndexOf(".");
    const hasExtension = extensionStart > 0;
    const stem = hasExtension ? baseName.slice(0, extensionStart) : baseName;
    const extension = hasExtension ? baseName.slice(extensionStart) : "";
    let path = `audio/${baseName}`;

    for (let copy = 2; takenPaths.has(path.toLowerCase()); copy++) {
        path = `audio/${stem} ${copy}${extension}`;
    }

    return path;
};

/** Packs the song and only the audio its regions still use. */
export const createProjectArchive = async (
    { tracks, loop, bpm }: Song,
    getAudioFile: (audioId: string) => File | undefined
) => {
    const archive: Zippable = {};
    const audioPaths = new Map<string, string>();

    for (const region of tracks.flatMap(({ regions }) => regions)) {
        if (region.kind !== "audio" || audioPaths.has(region.audioId)) {
            continue;
        }

        const { audioId } = region;
        const file = getAudioFile(audioId);

        if (!file) {
            throw new Error(`No audio stored for ${audioId}`);
        }

        const path = getUniqueAudioPath(file.name, archive);

        audioPaths.set(audioId, path);
        archive[path] = new Uint8Array(await file.arrayBuffer());
    }

    const manifest = {
        format: FORMAT_NAME,
        version: FORMAT_VERSION,
        bpm,
        loop,
        tracks: tracks.map((track) => ({
            name: track.name,
            color: track.color,
            kind: track.kind,
            instrument: track.instrument && {
                type: track.instrument.type,
                values: track.instrument.values,
            },
            volume: track.volume,
            pan: track.pan,
            muted: track.muted,
            soloed: track.soloed,
            isMaster: track.isMaster,
            effects: track.effects.map(({ type, values, bypassed }) => ({
                type,
                values,
                bypassed,
            })),
            regions: track.regions.map((region) =>
                region.kind === "audio"
                    ? {
                          kind: region.kind,
                          name: region.name,
                          audioFile: audioPaths.get(region.audioId),
                          startTime: region.startTime,
                          audioOffset: region.offset,
                          duration: region.duration,
                          audioDuration: region.audioDuration,
                          stretch: region.stretch,
                      }
                    : {
                          kind: region.kind,
                          name: region.name,
                          startTime: region.startTime,
                          offset: region.offset,
                          duration: region.duration,
                          notes: region.notes.map(
                              ({ pitch, start, duration, velocity }) => ({
                                  pitch,
                                  start,
                                  duration,
                                  velocity,
                              })
                          ),
                      }
            ),
        })),
    };

    archive[MANIFEST_PATH] = strToU8(JSON.stringify(manifest, null, 4));

    // Audio barely compresses, and storing it keeps saving fast.
    return new Blob([zipSync(archive, { level: 0 })], {
        type: "application/zip",
    });
};

const failInvalid = (): never => {
    throw new ProjectFileError("That isn't a valid project file");
};

const asRecord = (value: unknown) =>
    typeof value === "object" && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : failInvalid();

const asArray = (value: unknown) =>
    Array.isArray(value) ? (value as unknown[]) : failInvalid();

const asString = (value: unknown) =>
    typeof value === "string" ? value : failInvalid();

const asBoolean = (value: unknown) =>
    typeof value === "boolean" ? value : failInvalid();

const asNumber = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? value : failInvalid();

const asTime = (value: unknown) =>
    asNumber(value) >= 0 ? (value as number) : failInvalid();

/** Projects from before stretching have none, so they play as recorded. */
const asStretch = (value: unknown) => {
    if (value === undefined) {
        return 1;
    }

    const stretch = asNumber(value);

    return stretch >= MIN_STRETCH && stretch <= MAX_STRETCH
        ? stretch
        : failInvalid();
};

const readLoop = (value: unknown): Loop | null => {
    if (value === null || value === undefined) {
        return null;
    }

    const raw = asRecord(value);
    const loop = { start: asTime(raw.start), end: asTime(raw.end) };

    return loop.end > loop.start ? loop : failInvalid();
};

/** Projects saved before tracks could pan are centred. */
const readPan = (value: unknown) => {
    if (value === undefined) {
        return 0;
    }

    const pan = asNumber(value);

    return pan >= MIN_PAN && pan <= MAX_PAN ? pan : failInvalid();
};

/** Projects saved before instrument tracks only have audio tracks. */
const readKind = (value: unknown): TrackKind => {
    if (value === undefined) {
        return "audio";
    }

    return value === "audio" || value === "instrument" ? value : failInvalid();
};

/** Projects saved before tempo could change don't have one. */
const readBpm = (value: unknown) => {
    if (value === undefined) {
        return DEFAULT_BPM;
    }

    const bpm = asNumber(value);

    return bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : failInvalid();
};

const unpack = (bytes: Uint8Array): Unzipped => {
    try {
        return unzipSync(bytes);
    } catch {
        return failInvalid();
    }
};

const readManifest = (entries: Unzipped) => {
    const bytes = entries[MANIFEST_PATH] ?? failInvalid();

    let parsed: unknown;

    try {
        parsed = JSON.parse(strFromU8(bytes));
    } catch {
        return failInvalid();
    }

    const manifest = asRecord(parsed);

    if (manifest.format !== FORMAT_NAME) {
        return failInvalid();
    }

    if (asNumber(manifest.version) > FORMAT_VERSION) {
        throw new ProjectFileError(
            "This project was saved by a newer version of the app"
        );
    }

    return manifest;
};

/**
 * Reads a project file without touching the current song. Anything malformed
 * is refused here, because bad values would otherwise reach Tone and throw
 * while the app is rendering.
 */
export const readProjectArchive = async (
    file: File
): Promise<OpenedProject> => {
    const entries = unpack(new Uint8Array(await file.arrayBuffer()));
    const manifest = readManifest(entries);
    const audioFiles = new Map<string, File>();
    const audioIds = new Map<string, string>();
    const skippedEffects = new Set<string>();
    const skippedInstruments = new Set<string>();

    const getAudioId = (path: string) => {
        const existing = audioIds.get(path);

        if (existing) {
            return existing;
        }

        const bytes = entries[path];

        if (!bytes) {
            throw new ProjectFileError(`The project is missing ${path}`);
        }

        const audioId = createId("audio");
        const name = path.split("/").pop() as string;

        audioIds.set(path, audioId);
        audioFiles.set(audioId, new File([bytes as BlobPart], name));

        return audioId;
    };

    const readRegion = (value: unknown): Region => {
        const raw = asRecord(value);

        if (raw.kind === "midi") {
            return {
                kind: "midi",
                id: createId("region"),
                name: asString(raw.name),
                startTime: asTime(raw.startTime),
                // A MIDI region may start before its content.
                offset: asNumber(raw.offset),
                duration: asTime(raw.duration),
                notes: asArray(raw.notes).map(readNote),
            };
        }

        // Projects from before MIDI regions don't say their kind.
        if (raw.kind !== undefined && raw.kind !== "audio") {
            return failInvalid();
        }

        return {
            kind: "audio",
            id: createId("region"),
            audioId: getAudioId(asString(raw.audioFile)),
            name: asString(raw.name),
            startTime: asTime(raw.startTime),
            offset: asTime(raw.audioOffset),
            duration: asTime(raw.duration),
            audioDuration: asTime(raw.audioDuration),
            stretch: asStretch(raw.stretch),
        };
    };

    const readNote = (value: unknown): MidiNote => {
        const raw = asRecord(value);
        const pitch = asNumber(raw.pitch);
        const velocity = asNumber(raw.velocity);
        const duration = asNumber(raw.duration);

        if (
            !Number.isInteger(pitch) ||
            pitch < LOWEST_PITCH ||
            pitch > HIGHEST_PITCH ||
            velocity < 0 ||
            velocity > 1 ||
            duration <= 0
        ) {
            return failInvalid();
        }

        return createNote({
            pitch,
            start: asNumber(raw.start),
            duration,
            velocity,
        });
    };

    const readEffect = (value: unknown): EffectInstance[] => {
        const raw = asRecord(value);
        const type = asString(raw.type);

        if (!EFFECTS.some((effect) => effect.type === type)) {
            skippedEffects.add(type);

            return [];
        }

        return [
            restoreEffectInstance(
                type,
                asRecord(raw.values),
                asBoolean(raw.bypassed)
            ),
        ];
    };

    const readInstrument = (value: unknown): InstrumentInstance => {
        const raw = asRecord(value);
        const type = asString(raw.type);

        if (!INSTRUMENTS.some((instrument) => instrument.type === type)) {
            skippedInstruments.add(type);

            return restoreInstrumentInstance(DEFAULT_INSTRUMENT_TYPE, {});
        }

        return restoreInstrumentInstance(type, asRecord(raw.values));
    };

    const readTrack = (value: unknown): Track => {
        const raw = asRecord(value);
        const isMaster = asBoolean(raw.isMaster);
        const kind = isMaster ? "audio" : readKind(raw.kind);

        return {
            id: isMaster ? MASTER_TRACK_ID : createId("track"),
            name: asString(raw.name),
            color: asString(raw.color),
            kind,
            instrument:
                kind === "instrument" ? readInstrument(raw.instrument) : null,
            regions: isMaster
                ? []
                : asArray(raw.regions)
                      .map(readRegion)
                      .filter((region) => getRegionTrackKind(region) === kind),
            effects: asArray(raw.effects).flatMap(readEffect),
            volume: asNumber(raw.volume),
            pan: isMaster ? 0 : readPan(raw.pan),
            muted: asBoolean(raw.muted),
            soloed: asBoolean(raw.soloed),
            isImporting: false,
            isMaster,
        };
    };

    const tracks = asArray(manifest.tracks).map(readTrack);
    const masters = tracks.filter(({ isMaster }) => isMaster);

    if (masters.length !== 1) {
        return failInvalid();
    }

    return {
        // The rest of the app relies on the master being last.
        tracks: [...tracks.filter(({ isMaster }) => !isMaster), masters[0]],
        loop: readLoop(manifest.loop),
        bpm: readBpm(manifest.bpm),
        audioFiles,
        skippedEffects: [...skippedEffects],
        skippedInstruments: [...skippedInstruments],
    };
};
