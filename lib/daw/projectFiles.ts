import { PROJECT_EXTENSION } from "../constants";
import type { AudioFormat } from "./audioEncoding";
import { MANIFEST_PATH } from "./project";

interface PickerType {
    description: string;
    accept: Record<string, string[]>;
}

const PROJECT_PICKER_TYPES: PickerType[] = [
    {
        description: "DAW Project",
        accept: { "application/zip": [PROJECT_EXTENSION] },
    },
];

const AUDIO_PICKER_TYPES: Record<AudioFormat, PickerType[]> = {
    wav: [{ description: "WAV Audio", accept: { "audio/wav": [".wav"] } }],
    mp3: [{ description: "MP3 Audio", accept: { "audio/mpeg": [".mp3"] } }],
};

// Chromium only, and not yet part of TypeScript's DOM types.
declare global {
    interface Window {
        showSaveFilePicker?: (options: {
            suggestedName: string;
            types: PickerType[];
        }) => Promise<FileSystemFileHandle>;
        showOpenFilePicker?: (options: {
            types: PickerType[];
        }) => Promise<FileSystemFileHandle[]>;
        showDirectoryPicker?: (options: {
            id?: string;
            mode?: "read" | "readwrite";
            startIn?: "documents" | "desktop" | "music";
        }) => Promise<FileSystemDirectoryHandle>;
    }
}

/** Writes a file's contents in chunks, to disk or into a download. */
export type FileContents = (
    write: (chunk: Blob | Uint8Array<ArrayBuffer>) => Promise<void>
) => Promise<void>;

/** Remembers the last folder projects were opened or saved in. */
const PROJECT_PICKER_ID = "projects";

/**
 * Whether projects can be saved as folders, which only Chromium can do.
 * Elsewhere every save downloads a single-file archive.
 */
export const canSaveProjectFolders = () =>
    typeof window !== "undefined" && window.showDirectoryPicker !== undefined;

export interface PickedProjectFile {
    file: File;
    handle: FileSystemFileHandle | null;
}

const getProjectName = (fileName: string) =>
    fileName.endsWith(PROJECT_EXTENSION)
        ? fileName.slice(0, -PROJECT_EXTENSION.length)
        : fileName;

export const getPickedProjectName = ({ file }: PickedProjectFile) =>
    getProjectName(file.name);

/** Chromium's permission methods on file handles, which the DOM types lack. */
interface PermissionedHandle {
    queryPermission?: (descriptor: {
        mode: "readwrite";
    }) => Promise<PermissionState>;
    requestPermission?: (descriptor: {
        mode: "readwrite";
    }) => Promise<PermissionState>;
}

const READ_AND_WRITE = { mode: "readwrite" } as const;

/** Whether the page may still read the file or folder and save over it. */
export const canAccessFile = async (handle: FileSystemHandle) => {
    const { queryPermission } = handle as PermissionedHandle;

    return (
        !queryPermission ||
        (await queryPermission.call(handle, READ_AND_WRITE)) === "granted"
    );
};

/**
 * Asks to read the file and save over it again, as a reload forgets that.
 * Browsers only show the prompt from a user gesture, such as a click.
 */
export const requestFileAccess = async (handle: FileSystemHandle) => {
    const { requestPermission } = handle as PermissionedHandle;

    return (
        !requestPermission ||
        (await requestPermission.call(handle, READ_AND_WRITE)) === "granted"
    );
};

/**
 * Whether a remembered project is still where it was. A folder or file that
 * was moved or deleted says so. One the page may not read until the user
 * allows it again can't be checked, so it counts as there, and opening it
 * finds out.
 */
export const isProjectStillThere = async (
    handle: FileSystemDirectoryHandle | FileSystemFileHandle
) => {
    try {
        if (handle.kind === "directory") {
            await handle.getFileHandle(MANIFEST_PATH);
        } else {
            await handle.getFile();
        }

        return true;
    } catch (error) {
        return !(
            error instanceof DOMException && error.name === "NotFoundError"
        );
    }
};

/** A remembered project's name: its folder's, or its file's without `.daw`. */
export const getHandleProjectName = (handle: FileSystemHandle) =>
    handle.kind === "directory" ? handle.name : getProjectName(handle.name);

/** Resolves with null when the user dismisses the browser's file picker. */
const orCancelled = async <T>(picker: Promise<T>) => {
    try {
        return await picker;
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
            return null;
        }

        throw error;
    }
};

const downloadFile = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = fileName;
    link.click();
    // Revoking straight away can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/** Collects the contents into a blob, which the browser may keep on disk. */
const downloadContents = async (contents: FileContents, fileName: string) => {
    const parts: BlobPart[] = [];

    await contents(async (chunk) => {
        parts.push(chunk as BlobPart);
    });
    downloadFile(new Blob(parts), fileName);
};

/**
 * Asks where to save a new file. Browsers without file access download it
 * instead. `onStart` runs once a place is chosen, before the slow part.
 * Resolves with false if the user cancels.
 */
const writeNewFile = async (
    contents: FileContents,
    fileName: string,
    types: PickerType[],
    onStart: () => void
) => {
    if (!window.showSaveFilePicker) {
        onStart();
        await downloadContents(contents, fileName);

        return true;
    }

    // The picker needs a user gesture, which expires, so it has to come
    // before the slow part of creating the file.
    const target = await orCancelled(
        window.showSaveFilePicker({ suggestedName: fileName, types })
    );

    if (!target) {
        return false;
    }

    onStart();

    // Writes go to a temporary file, so a failure leaves the old file whole.
    const writable = await target.createWritable();

    try {
        await contents((chunk) => writable.write(chunk));
        await writable.close();
    } catch (error) {
        await writable.abort();

        throw error;
    }

    return true;
};

/**
 * Asks where to save a single-file project archive. Resolves with false if
 * the user cancels.
 */
export const writeArchiveFile = (
    contents: FileContents,
    projectName: string,
    onStart: () => void
) =>
    writeNewFile(
        contents,
        projectName + PROJECT_EXTENSION,
        PROJECT_PICKER_TYPES,
        onStart
    );

/** Downloads a project archive, for browsers that can't save folders. */
export const downloadArchiveFile = (
    contents: FileContents,
    projectName: string
) => downloadContents(contents, projectName + PROJECT_EXTENSION);

/**
 * Asks where to save a bounce, always as a new file. Resolves with false if
 * the user cancels.
 */
export const writeAudioFile = (
    createAudio: () => Promise<Blob>,
    projectName: string,
    format: AudioFormat,
    onStart: () => void
) =>
    writeNewFile(
        async (write) => write(await createAudio()),
        `${projectName}.${format}`,
        AUDIO_PICKER_TYPES[format],
        onStart
    );

/**
 * Asks where to put a project folder, as the folder it goes in. Resolves
 * with null if the user cancels.
 */
export const pickProjectLocation = () =>
    orCancelled(
        (
            window.showDirectoryPicker as NonNullable<
                Window["showDirectoryPicker"]
            >
        )({
            id: PROJECT_PICKER_ID,
            mode: "readwrite",
            startIn: "documents",
        })
    );

/** Asks for a project folder to open. Resolves with null if cancelled. */
export const pickProjectFolder = () =>
    orCancelled(
        (
            window.showDirectoryPicker as NonNullable<
                Window["showDirectoryPicker"]
            >
        )({
            id: PROJECT_PICKER_ID,
            // Asked now, so saving later doesn't need a second prompt.
            mode: "readwrite",
        })
    );

const pickWithFileInput = () =>
    new Promise<File | null>((resolve) => {
        const input = document.createElement("input");

        input.type = "file";
        input.accept = PROJECT_EXTENSION;
        input.onchange = () => resolve(input.files?.[0] ?? null);
        input.oncancel = () => resolve(null);
        input.click();
    });

/** Asks for a project archive to open. Resolves with null if cancelled. */
export const pickProjectFile = async (): Promise<PickedProjectFile | null> => {
    if (!window.showOpenFilePicker) {
        const file = await pickWithFileInput();

        return file && { file, handle: null };
    }

    const handles = await orCancelled(
        window.showOpenFilePicker({ types: PROJECT_PICKER_TYPES })
    );

    if (!handles) {
        return null;
    }

    return { file: await handles[0].getFile(), handle: handles[0] };
};
