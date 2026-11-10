import { PROJECT_EXTENSION } from "../constants";
import type { AudioFormat } from "./audioEncoding";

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
    }
}

/** Where a project was saved. Without a handle, Save has to download again. */
export interface SavedProjectFile {
    name: string;
    handle: FileSystemFileHandle | null;
}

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

/** Whether the page may still read the file and save over it without asking. */
export const canAccessFile = async (handle: FileSystemFileHandle) => {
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
export const requestFileAccess = async (handle: FileSystemFileHandle) => {
    const { requestPermission } = handle as PermissionedHandle;

    return (
        !requestPermission ||
        (await requestPermission.call(handle, READ_AND_WRITE)) === "granted"
    );
};

/** A remembered file's project name, from its file name. */
export const getHandleProjectName = (handle: FileSystemFileHandle) =>
    getProjectName(handle.name);

/**
 * Fetches a project served with the app. It has no file handle, so saving it
 * asks where to save, the way a first save does.
 */
export const fetchProjectFile = async (
    url: string,
    signal?: AbortSignal
): Promise<PickedProjectFile> => {
    // Kept out of the HTTP cache: a load cut short, as React's double mount
    // does in development, leaves a partial entry that Chrome then fails to
    // resume with a range request (206, net::ERR_FAILED).
    const response = await fetch(encodeURI(url), {
        signal,
        cache: "no-store",
    });

    if (!response.ok) {
        throw new Error(`Failed to fetch ${url}`);
    }

    const fileName = url.split("/").pop() as string;

    return { file: new File([await response.blob()], fileName), handle: null };
};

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

interface WrittenFile {
    fileName: string;
    /** Null when the browser could only download the file. */
    handle: FileSystemFileHandle | null;
}

/**
 * Saves over `handle`, or asks where to save when there is no handle yet.
 * Browsers without file access download the file instead. Resolves with null
 * if the user cancels.
 */
const writeFile = async (
    createFile: () => Promise<Blob>,
    fileName: string,
    types: PickerType[],
    handle: FileSystemFileHandle | null
): Promise<WrittenFile | null> => {
    if (!window.showSaveFilePicker) {
        downloadFile(await createFile(), fileName);

        return { fileName, handle: null };
    }

    // The picker and permission prompt need a user gesture, which expires, so
    // both have to come before the slow part of creating the file.
    const target =
        handle ??
        (await orCancelled(
            window.showSaveFilePicker({ suggestedName: fileName, types })
        ));

    if (!target) {
        return null;
    }

    // Writes go to a temporary file, so a failure leaves the old file whole.
    const writable = await target.createWritable();

    try {
        await writable.write(await createFile());
        await writable.close();
    } catch (error) {
        await writable.abort();

        throw error;
    }

    return { fileName: target.name, handle: target };
};

/** Saves the project, over `handle` when it has been saved before. */
export const writeProjectFile = async (
    createArchive: () => Promise<Blob>,
    projectName: string,
    handle: FileSystemFileHandle | null
): Promise<SavedProjectFile | null> => {
    const written = await writeFile(
        createArchive,
        projectName + PROJECT_EXTENSION,
        PROJECT_PICKER_TYPES,
        handle
    );

    return (
        written && {
            name: getProjectName(written.fileName),
            handle: written.handle,
        }
    );
};

/**
 * Asks where to save a bounce, always as a new file. Resolves with false if
 * the user cancels.
 */
export const writeAudioFile = async (
    createAudio: () => Promise<Blob>,
    projectName: string,
    format: AudioFormat
) =>
    (await writeFile(
        createAudio,
        `${projectName}.${format}`,
        AUDIO_PICKER_TYPES[format],
        null
    )) !== null;

const pickWithFileInput = () =>
    new Promise<File | null>((resolve) => {
        const input = document.createElement("input");

        input.type = "file";
        input.accept = PROJECT_EXTENSION;
        input.onchange = () => resolve(input.files?.[0] ?? null);
        input.oncancel = () => resolve(null);
        input.click();
    });

/** Asks for a project to open. Resolves with null if the user cancels. */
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
