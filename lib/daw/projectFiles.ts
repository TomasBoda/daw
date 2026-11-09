import { PROJECT_EXTENSION } from "./project";

const PICKER_TYPES = [
    {
        description: "DAW Project",
        accept: { "application/zip": [PROJECT_EXTENSION] },
    },
];

// Chromium only, and not yet part of TypeScript's DOM types.
declare global {
    interface Window {
        showSaveFilePicker?: (options: {
            suggestedName: string;
            types: typeof PICKER_TYPES;
        }) => Promise<FileSystemFileHandle>;
        showOpenFilePicker?: (options: {
            types: typeof PICKER_TYPES;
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

/**
 * Saves over `handle`, or asks where to save when there is no handle yet.
 * Browsers without file access download the project instead. Resolves with
 * null if the user cancels.
 */
export const writeProjectFile = async (
    createArchive: () => Promise<Blob>,
    projectName: string,
    handle: FileSystemFileHandle | null
): Promise<SavedProjectFile | null> => {
    if (!window.showSaveFilePicker) {
        downloadFile(await createArchive(), projectName + PROJECT_EXTENSION);

        return { name: projectName, handle: null };
    }

    // The picker and permission prompt need a user gesture, which expires, so
    // both have to come before the slow part of building the archive.
    const target =
        handle ??
        (await orCancelled(
            window.showSaveFilePicker({
                suggestedName: projectName + PROJECT_EXTENSION,
                types: PICKER_TYPES,
            })
        ));

    if (!target) {
        return null;
    }

    // Writes go to a temporary file, so a failure leaves the old project whole.
    const writable = await target.createWritable();

    try {
        await writable.write(await createArchive());
        await writable.close();
    } catch (error) {
        await writable.abort();

        throw error;
    }

    return { name: getProjectName(target.name), handle: target };
};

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
        window.showOpenFilePicker({ types: PICKER_TYPES })
    );

    if (!handles) {
        return null;
    }

    return { file: await handles[0].getFile(), handle: handles[0] };
};
