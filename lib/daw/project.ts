import { inflateSync, strToU8, Zip, ZipPassThrough } from "fflate";
import {
    DEFAULT_BPM,
    MASTER_TRACK_COLOR,
    MASTER_TRACK_ID,
    MAX_BPM,
    MAX_PAN,
    MAX_SIGNATURE_BEATS,
    MAX_STRETCH,
    MIN_BPM,
    MIN_PAN,
    MIN_STRETCH,
    SIGNATURE_UNITS,
    TRACK_COLORS,
} from "../constants";
import { EFFECTS, restoreEffectInstance } from "./effects/registry";
import {
    DEFAULT_INSTRUMENT_TYPE,
    INSTRUMENTS,
    restoreInstrumentInstance,
} from "./instruments/registry";
import { createNote, HIGHEST_PITCH, LOWEST_PITCH } from "./midi";
import { DEFAULT_SIGNATURE, type Loop, type TimeSignature } from "./timeline";
import {
    canOutputTo,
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
 * A project is saved as a folder holding `project.json` and its audio files,
 * which `project.json` refers to by relative path (see `projectFolder.ts`).
 * The same manifest also goes in a single-file archive, a zip with an `audio`
 * folder, for sharing a project and for browsers that can't write folders.
 *
 * IDs are left out of the file and created afresh on open. They only count up
 * within a session, so saved ones would collide with those made later.
 */
export const MANIFEST_PATH = "project.json";
const FORMAT_NAME = "daw-project";
/**
 * 2 added instrument tracks, 3 MIDI regions, 4 bus tracks and outputs, 5 the
 * time signature.
 */
const FORMAT_VERSION = 5;
const ARCHIVE_AUDIO_FOLDER = "audio";

/**
 * The track palette before the redesign, with the name each colour has in
 * today's palette, so projects saved with it open in the new colours.
 */
const FORMER_TRACK_COLORS: Record<string, string> = {
    "oklch(0.76 0.13 75)": "Orange",
    "oklch(0.74 0.11 210)": "Teal",
    "oklch(0.74 0.14 150)": "Green",
    "oklch(0.7 0.14 300)": "Purple",
    "oklch(0.7 0.15 25)": "Red",
    "oklch(0.7 0.12 255)": "Blue",
    "oklch(0.76 0.12 180)": "Teal",
    "oklch(0.72 0.14 345)": "Pink",
};
const FORMER_MASTER_TRACK_COLOR = "oklch(0.7 0.02 275)";

export interface Song {
    tracks: Track[];
    loop: Loop | null;
    bpm: number;
    signature: TimeSignature;
}

export interface OpenedProject extends Song {
    /** Each audio ID's path in the project, as `project.json` gives it. */
    audioPaths: Map<string, string>;
    /** Effects in the file that this version of the app doesn't have. */
    skippedEffects: string[];
    /**
     * Instruments in the file that this version of the app doesn't have.
     * Their tracks play the default instrument instead.
     */
    skippedInstruments: string[];
}

export interface OpenedArchive extends OpenedProject {
    audioFiles: Map<string, File>;
}

/** A problem with a project file, with a message fit to show the user. */
export class ProjectFileError extends Error {}

/** Every audio ID the song's regions use. */
export const getUsedAudioIds = (tracks: Track[]) =>
    new Set(
        tracks.flatMap(({ regions }) =>
            regions.flatMap((region) =>
                region.kind === "audio" ? [region.audioId] : []
            )
        )
    );

/**
 * A name for `fileName` in a folder whose names are `taken`, lower-cased:
 * case-insensitive, because the folder may be on such a disk.
 */
export const getUniqueFileName = (fileName: string, taken: Set<string>) => {
    const baseName = fileName.split("/").pop() || "Audio";
    const extensionStart = baseName.lastIndexOf(".");
    const hasExtension = extensionStart > 0;
    const stem = hasExtension ? baseName.slice(0, extensionStart) : baseName;
    const extension = hasExtension ? baseName.slice(extensionStart) : "";
    let name = baseName;

    for (let copy = 2; taken.has(name.toLowerCase()); copy++) {
        name = `${stem} ${copy}${extension}`;
    }

    return name;
};

/** The song as `project.json`, with each audio ID's file from `getPath`. */
export const createManifest = (
    { tracks, loop, bpm, signature }: Song,
    getPath: (audioId: string) => string
) => {
    const manifest = {
        format: FORMAT_NAME,
        version: FORMAT_VERSION,
        bpm,
        signature: { beats: signature.beats, unit: signature.unit },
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
            // IDs aren't saved, so a track names its bus by its place in
            // this list. The master, which has none, is left out.
            output: track.isMaster
                ? undefined
                : tracks.findIndex(({ id, isMaster }) =>
                      // A bus that is missing would be the master.
                      tracks.some((bus) => bus.id === track.outputId)
                          ? id === track.outputId
                          : isMaster
                  ),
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
                          audioFile: getPath(region.audioId),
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

    return JSON.stringify(manifest, null, 4);
};

/**
 * Streams the song and only the audio its regions use into a zip, one chunk
 * at a time, so even a large project never has to fit in memory at once.
 * Audio barely compresses, so it is stored as it is.
 */
export const writeProjectArchive = async (
    song: Song,
    getAudioFile: (audioId: string) => File | undefined,
    write: (chunk: Uint8Array<ArrayBuffer>) => Promise<void>
) => {
    let written = Promise.resolve();
    let failure: unknown = null;
    const zip = new Zip((error, chunk) => {
        if (error) {
            failure = error;
        } else {
            written = written.then(() => write(chunk));
        }
    });
    const taken = new Set<string>();
    const paths = new Map<string, string>();

    for (const audioId of getUsedAudioIds(song.tracks)) {
        const file = getAudioFile(audioId);

        if (!file) {
            throw new Error(`No audio stored for ${audioId}`);
        }

        const name = getUniqueFileName(file.name, taken);
        const path = `${ARCHIVE_AUDIO_FOLDER}/${name}`;
        const entry = new ZipPassThrough(path);
        const reader = file.stream().getReader();

        taken.add(name.toLowerCase());
        paths.set(audioId, path);
        zip.add(entry);

        for (;;) {
            const { done, value } = await reader.read();

            entry.push(done ? new Uint8Array(0) : value, done);
            // Waits for the disk, so reading never runs far ahead of it.
            await written;

            if (failure) {
                throw failure;
            }

            if (done) {
                break;
            }
        }
    }

    const manifest = new ZipPassThrough(MANIFEST_PATH);

    zip.add(manifest);
    manifest.push(
        strToU8(createManifest(song, (audioId) => paths.get(audioId) ?? "")),
        true
    );
    zip.end();
    await written;

    if (failure) {
        throw failure;
    }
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

    return value === "audio" || value === "instrument" || value === "bus"
        ? value
        : failInvalid();
};

/** Projects saved before tempo could change don't have one. */
const readBpm = (value: unknown) => {
    if (value === undefined) {
        return DEFAULT_BPM;
    }

    const bpm = asNumber(value);

    return bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : failInvalid();
};

/** Projects saved before the signature could change are in 4/4. */
const readSignature = (value: unknown): TimeSignature => {
    if (value === undefined) {
        return DEFAULT_SIGNATURE;
    }

    const raw = asRecord(value);
    const beats = asNumber(raw.beats);
    const unit = asNumber(raw.unit);

    return Number.isInteger(beats) &&
        beats >= 1 &&
        beats <= MAX_SIGNATURE_BEATS &&
        SIGNATURE_UNITS.includes(unit)
        ? { beats, unit }
        : failInvalid();
};

/** Parses `project.json`, refusing anything that isn't a project. */
const readManifest = (text: string) => {
    let parsed: unknown;

    try {
        parsed = JSON.parse(text);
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
 * Reads the song from `project.json` without touching the current one, giving
 * each audio file it names a fresh ID. Anything malformed is refused here,
 * because bad values would otherwise reach Tone and throw while the app is
 * rendering.
 */
export const readProjectManifest = (text: string): OpenedProject => {
    const manifest = readManifest(text);
    const audioIds = new Map<string, string>();
    const audioPaths = new Map<string, string>();
    const skippedEffects = new Set<string>();
    const skippedInstruments = new Set<string>();

    const getAudioId = (path: string) => {
        const existing = audioIds.get(path);

        if (existing) {
            return existing;
        }

        const audioId = createId("audio");

        audioIds.set(path, audioId);
        audioPaths.set(audioId, path);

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

    // A colour from the palette before the redesign becomes today's.
    const readColor = (value: unknown) => {
        const color = asString(value);

        if (color === FORMER_MASTER_TRACK_COLOR) {
            return MASTER_TRACK_COLOR;
        }

        return (
            TRACK_COLORS.find(({ name }) => name === FORMER_TRACK_COLORS[color])
                ?.value ?? color
        );
    };

    const readTrack = (value: unknown): Track => {
        const raw = asRecord(value);
        const isMaster = asBoolean(raw.isMaster);
        // The master is a bus, which projects from before buses don't say.
        const kind = isMaster ? "bus" : readKind(raw.kind);

        return {
            id: isMaster ? MASTER_TRACK_ID : createId("track"),
            name: asString(raw.name),
            color: readColor(raw.color),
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
            // Set below, once every track has its ID.
            outputId: isMaster ? null : MASTER_TRACK_ID,
            isMaster,
        };
    };

    const rawTracks = asArray(manifest.tracks);
    const tracks = rawTracks.map(readTrack);
    const masters = tracks.filter(({ isMaster }) => isMaster);

    if (masters.length !== 1) {
        return failInvalid();
    }

    // A track names its bus by its place in the file. Projects from before
    // buses name none, so every track plays into the master.
    rawTracks.forEach((value, index) => {
        const { output } = asRecord(value);
        const track = tracks[index];

        if (track.isMaster || output === undefined) {
            return;
        }

        const bus = tracks[asNumber(output)];

        if (bus?.kind !== "bus" || bus === track) {
            return failInvalid();
        }

        track.outputId = bus.id;
    });

    // Only checked now that every output is set: buses playing into each
    // other in a loop would be silent.
    if (
        tracks.some(
            (track) =>
                !track.isMaster &&
                !canOutputTo(
                    track,
                    tracks.find(({ id }) => id === track.outputId) as Track,
                    tracks
                )
        )
    ) {
        return failInvalid();
    }

    return {
        // The rest of the app relies on the master being last.
        tracks: [...tracks.filter(({ isMaster }) => !isMaster), masters[0]],
        loop: readLoop(manifest.loop),
        bpm: readBpm(manifest.bpm),
        signature: readSignature(manifest.signature),
        audioPaths,
        skippedEffects: [...skippedEffects],
        skippedInstruments: [...skippedInstruments],
    };
};

const END_OF_DIRECTORY_SIGNATURE = 0x06054b50;
const DIRECTORY_ENTRY_SIGNATURE = 0x02014b50;
const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const END_OF_DIRECTORY_SIZE = 22;
const MAX_COMMENT_SIZE = 0xffff;
const LOCAL_HEADER_SIZE = 30;
const STORED = 0;
const DEFLATED = 8;

interface ArchiveEntry {
    method: number;
    size: number;
    headerOffset: number;
}

/** Reads the zip's table of contents from its end. */
const readArchiveDirectory = async (archive: Blob) => {
    const tailStart = Math.max(
        0,
        archive.size - END_OF_DIRECTORY_SIZE - MAX_COMMENT_SIZE
    );
    const tail = new DataView(await archive.slice(tailStart).arrayBuffer());
    let end = tail.byteLength - END_OF_DIRECTORY_SIZE;

    while (
        end >= 0 &&
        tail.getUint32(end, true) !== END_OF_DIRECTORY_SIGNATURE
    ) {
        end--;
    }

    if (end < 0) {
        return failInvalid();
    }

    const count = tail.getUint16(end + 10, true);
    const directorySize = tail.getUint32(end + 12, true);
    const directoryOffset = tail.getUint32(end + 16, true);
    const directory = new DataView(
        await archive
            .slice(directoryOffset, directoryOffset + directorySize)
            .arrayBuffer()
    );
    const decoder = new TextDecoder();
    const entries = new Map<string, ArchiveEntry>();
    let offset = 0;

    for (let index = 0; index < count; index++) {
        if (
            offset + 46 > directory.byteLength ||
            directory.getUint32(offset, true) !== DIRECTORY_ENTRY_SIGNATURE
        ) {
            return failInvalid();
        }

        const nameLength = directory.getUint16(offset + 28, true);
        const extraLength = directory.getUint16(offset + 30, true);
        const commentLength = directory.getUint16(offset + 32, true);
        const name = decoder.decode(
            new Uint8Array(
                directory.buffer,
                directory.byteOffset + offset + 46,
                nameLength
            )
        );

        entries.set(name, {
            method: directory.getUint16(offset + 10, true),
            size: directory.getUint32(offset + 20, true),
            headerOffset: directory.getUint32(offset + 42, true),
        });
        offset += 46 + nameLength + extraLength + commentLength;
    }

    return entries;
};

/**
 * One entry's contents as part of the archive. Stored audio is a slice of the
 * file, so nothing is read until it decodes.
 */
const readArchiveEntry = async (
    archive: Blob,
    { method, size, headerOffset }: ArchiveEntry
): Promise<Blob> => {
    const header = new DataView(
        await archive
            .slice(headerOffset, headerOffset + LOCAL_HEADER_SIZE)
            .arrayBuffer()
    );

    if (
        header.byteLength < LOCAL_HEADER_SIZE ||
        header.getUint32(0, true) !== LOCAL_HEADER_SIGNATURE
    ) {
        return failInvalid();
    }

    const start =
        headerOffset +
        LOCAL_HEADER_SIZE +
        header.getUint16(26, true) +
        header.getUint16(28, true);
    const contents = archive.slice(start, start + size);

    if (method === STORED) {
        return contents;
    }

    if (method === DEFLATED) {
        try {
            const bytes = inflateSync(
                new Uint8Array(await contents.arrayBuffer())
            );

            return new Blob([bytes as BlobPart]);
        } catch {
            return failInvalid();
        }
    }

    return failInvalid();
};

/**
 * Reads a single-file project, without touching the current song. Its audio
 * comes as slices of the file rather than being read in whole up front.
 */
export const readProjectArchive = async (
    file: File
): Promise<OpenedArchive> => {
    const entries = await readArchiveDirectory(file);
    const manifestEntry = entries.get(MANIFEST_PATH) ?? failInvalid();
    const project = readProjectManifest(
        await (await readArchiveEntry(file, manifestEntry)).text()
    );
    const audioFiles = new Map(
        await Promise.all(
            [...project.audioPaths].map(async ([audioId, path]) => {
                const entry = entries.get(path);

                if (!entry) {
                    throw new ProjectFileError(
                        `The project is missing ${path}`
                    );
                }

                const contents = await readArchiveEntry(file, entry);
                const name = path.split("/").pop() as string;

                return [audioId, new File([contents], name)] as const;
            })
        )
    );

    return { ...project, audioFiles };
};
