import {
    createManifest,
    getUniqueFileName,
    getUsedAudioIds,
    MANIFEST_PATH,
    ProjectFileError,
    readProjectManifest,
    type OpenedArchive,
    type Song,
} from "./project";

/**
 * A project saved as a folder, like a Logic project:
 *
 *     My Song/
 *         project.json
 *         Audio Files/
 *             Vocals.wav
 *
 * Each audio file is copied in once, as soon as the song uses it, and never
 * changes after that, so a save only writes `project.json`, however much
 * audio the song has. Copies, splits and pastes of a region share its file.
 */
const AUDIO_FOLDER = "Audio Files";
/** Audio copies at once. More only make each one slower. */
const MAX_PARALLEL_COPIES = 4;
const UNSAFE_NAME_CHARACTERS = /[/\\:*?"<>|]/g;

export interface SaveProgress {
    copied: number;
    total: number;
}

const isNotFound = (error: unknown) =>
    error instanceof DOMException &&
    (error.name === "NotFoundError" || error.name === "TypeMismatchError");

/** A folder name from a project name, which may hold any character. */
export const getProjectFolderName = (name: string) =>
    name.replace(UNSAFE_NAME_CHARACTERS, "-").trim() || "Untitled";

const isEmptyFolder = async (folder: FileSystemDirectoryHandle) =>
    (await folder.keys().next()).done === true;

/** The folder holding a relative path's file, and the file's name. */
const resolvePath = async (
    root: FileSystemDirectoryHandle,
    path: string,
    create: boolean
) => {
    const parts = path.split("/");
    const name = parts.pop() as string;
    let folder = root;

    for (const part of parts) {
        folder = await folder.getDirectoryHandle(part, { create });
    }

    return { folder, name };
};

/** Writes a whole file, which replaces the old one only once complete. */
const writeWholeFile = async (
    handle: FileSystemFileHandle,
    contents: File | string
) => {
    const writable = await handle.createWritable();

    if (typeof contents === "string") {
        try {
            await writable.write(contents);
            await writable.close();
        } catch (error) {
            await writable.abort().catch(() => {});

            throw error;
        }
    } else {
        // Streams, so a large file never has to be in memory. A failure
        // aborts the write and leaves no partial file.
        await contents.stream().pipeTo(writable);
    }
};

export class ProjectFolder {
    /** Where each audio ID's file is, relative to the folder. */
    private paths: Map<string, string>;
    private copies = new Map<string, Promise<File>>();
    /** Audio that couldn't be copied ahead of a save, which retries it. */
    private failedCopies = new Set<string>();
    private audioFolder: Promise<FileSystemDirectoryHandle> | null = null;
    /** File names in the audio folder, lower-cased, taken or being copied. */
    private takenNames: Promise<Set<string>> | null = null;
    private activeCopies = 0;
    private waitingCopies: (() => void)[] = [];

    constructor(
        readonly handle: FileSystemDirectoryHandle,
        paths = new Map<string, string>()
    ) {
        this.paths = paths;
    }

    get name() {
        return this.handle.name;
    }

    /** Whether the audio is in the folder, or on its way. */
    hasAudio(audioId: string) {
        return this.paths.has(audioId) || this.copies.has(audioId);
    }

    /**
     * Copies audio the song has started using into the folder ahead of the
     * next save, so that save stays quick. Resolves with the folder's copy,
     * or null if it couldn't be written.
     */
    prepareAudio(audioId: string, file: File | undefined) {
        if (!file || this.hasAudio(audioId) || this.failedCopies.has(audioId)) {
            return null;
        }

        return this.copyAudio(audioId, file).catch((error: unknown) => {
            this.failedCopies.add(audioId);
            console.warn("Couldn't copy audio into the project", error);

            return null;
        });
    }

    /**
     * Saves the song: first any audio it uses that isn't in the folder yet,
     * then `project.json`, so it never refers to a file that isn't there.
     * `onCopied` receives the folder's copy of each file as it is written.
     */
    async save(
        song: Song,
        getAudioFile: (audioId: string) => File | undefined,
        onCopied: (audioId: string, file: File) => void,
        onProgress: (progress: SaveProgress) => void
    ) {
        const missing = [...getUsedAudioIds(song.tracks)].filter(
            (audioId) => !this.paths.has(audioId)
        );
        let copied = 0;

        if (missing.length > 0) {
            onProgress({ copied, total: missing.length });
        }

        await Promise.all(
            missing.map(async (audioId) => {
                const file = getAudioFile(audioId);

                if (!file) {
                    throw new Error(`No audio stored for ${audioId}`);
                }

                onCopied(audioId, await this.copyAudio(audioId, file));
                copied++;
                onProgress({ copied, total: missing.length });
            })
        );

        const manifest = createManifest(song, (audioId) => {
            const path = this.paths.get(audioId);

            if (!path) {
                throw new Error(`No file in the project for ${audioId}`);
            }

            return path;
        });

        await writeWholeFile(
            await this.handle.getFileHandle(MANIFEST_PATH, { create: true }),
            manifest
        );
    }

    /**
     * Deletes the files of audio nothing uses any more, and resolves with
     * their IDs. Only files this project wrote or listed are touched, so
     * anything else put in the folder stays.
     */
    async removeUnusedAudio(usedAudioIds: Set<string>) {
        const removed: string[] = [];

        for (const [audioId, path] of [...this.paths]) {
            if (usedAudioIds.has(audioId) || this.copies.has(audioId)) {
                continue;
            }

            try {
                const { folder, name } = await resolvePath(
                    this.handle,
                    path,
                    false
                );

                await folder.removeEntry(name);
            } catch (error) {
                if (!isNotFound(error)) {
                    console.warn(`Couldn't delete unused ${path}`, error);
                    continue;
                }
            }

            this.paths.delete(audioId);
            removed.push(audioId);
        }

        return removed;
    }

    /** One copy per audio ID: later calls share the first. */
    private copyAudio(audioId: string, file: File) {
        const existing = this.copies.get(audioId);

        if (existing) {
            return existing;
        }

        const copy = this.writeAudio(audioId, file).finally(() =>
            this.copies.delete(audioId)
        );

        this.copies.set(audioId, copy);
        this.failedCopies.delete(audioId);

        return copy;
    }

    private async writeAudio(audioId: string, file: File) {
        await this.whenCopySlotFree();

        let name: string | null = null;
        let folder: FileSystemDirectoryHandle | null = null;

        try {
            folder = await this.getAudioFolder();

            const taken = await this.getTakenNames();

            // Reserved straight away, so copies at once never share a name.
            name = getUniqueFileName(file.name, taken);
            taken.add(name.toLowerCase());

            const handle = await folder.getFileHandle(name, { create: true });

            await writeWholeFile(handle, file);
            this.paths.set(audioId, `${AUDIO_FOLDER}/${name}`);

            return await handle.getFile();
        } catch (error) {
            if (folder && name) {
                // `getFileHandle` already made an empty file.
                await folder.removeEntry(name).catch(() => {});
                (await this.getTakenNames()).delete(name.toLowerCase());
            }

            throw error;
        } finally {
            this.releaseCopySlot();
        }
    }

    private getAudioFolder() {
        this.audioFolder ??= this.handle.getDirectoryHandle(AUDIO_FOLDER, {
            create: true,
        });

        return this.audioFolder;
    }

    private getTakenNames() {
        this.takenNames ??= this.getAudioFolder().then(async (folder) => {
            const names = new Set<string>();

            for await (const name of folder.keys()) {
                names.add(name.toLowerCase());
            }

            return names;
        });

        return this.takenNames;
    }

    private async whenCopySlotFree() {
        if (this.activeCopies < MAX_PARALLEL_COPIES) {
            this.activeCopies++;

            return;
        }

        // The slot passes straight to the next copy, so the count holds.
        await new Promise<void>((resolve) => this.waitingCopies.push(resolve));
    }

    private releaseCopySlot() {
        const next = this.waitingCopies.shift();

        if (next) {
            next();
        } else {
            this.activeCopies--;
        }
    }
}

/**
 * Makes the folder for a project saved for the first time or as a new copy,
 * named after it inside `location`. If that name is taken, it adds a number,
 * so a save never mixes with another project or overwrites anything. A
 * location that is itself an empty folder of that name is used as it is, as
 * when it was just made in the picker.
 */
export const createProjectFolder = async (
    location: FileSystemDirectoryHandle,
    projectName: string
) => {
    const baseName = getProjectFolderName(projectName);

    if (location.name === baseName && (await isEmptyFolder(location))) {
        return new ProjectFolder(location);
    }

    for (let copy = 1; ; copy++) {
        const name = copy === 1 ? baseName : `${baseName} ${copy}`;

        try {
            const existing = await location.getDirectoryHandle(name);

            if (await isEmptyFolder(existing)) {
                return new ProjectFolder(existing);
            }
        } catch (error) {
            if (!(error instanceof DOMException)) {
                throw error;
            }

            // A file of that name is taken too.
            if (error.name === "NotFoundError") {
                return new ProjectFolder(
                    await location.getDirectoryHandle(name, { create: true })
                );
            }
        }
    }
};

/**
 * Reads a project folder, without touching the current song. Its audio comes
 * as the folder's own files, which are only read as they decode.
 */
export const readProjectFolder = async (
    handle: FileSystemDirectoryHandle
): Promise<OpenedArchive & { folder: ProjectFolder }> => {
    let text: string;

    try {
        const manifest = await handle.getFileHandle(MANIFEST_PATH);

        text = await (await manifest.getFile()).text();
    } catch (error) {
        if (isNotFound(error)) {
            throw new ProjectFileError(
                `"${handle.name}" isn't a project folder`
            );
        }

        throw error;
    }

    const project = readProjectManifest(text);
    const audioFiles = new Map(
        await Promise.all(
            [...project.audioPaths].map(async ([audioId, path]) => {
                try {
                    const { folder, name } = await resolvePath(
                        handle,
                        path,
                        false
                    );
                    const file = await (
                        await folder.getFileHandle(name)
                    ).getFile();

                    return [audioId, file] as const;
                } catch (error) {
                    // Also a path such as "../x", which handles refuse.
                    if (isNotFound(error) || error instanceof TypeError) {
                        throw new ProjectFileError(
                            `The project is missing ${path}`
                        );
                    }

                    throw error;
                }
            })
        )
    );

    return {
        ...project,
        audioFiles,
        folder: new ProjectFolder(handle, new Map(project.audioPaths)),
    };
};
