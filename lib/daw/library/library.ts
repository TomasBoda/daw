import type { LucideIcon } from "lucide-react";

/** One sound users can preview and add to a track. */
export interface LibrarySound {
    /** Unique across the whole library: the category's id and the file. */
    id: string;
    name: string;
    /** Where the audio is served from. */
    url: string;
    /** The tempo a loop was made at, if it is a loop. */
    bpm?: number;
    bars?: number;
    /** The key an instrument plays in, as it reads, such as "E minor". */
    key?: string;
}

/** A folder in the library's category list, such as Drum Kits. */
export interface LibraryCategory {
    id: string;
    name: string;
    icon: LucideIcon;
    sounds: LibrarySound[];
}

interface CategoryDefinition {
    id: string;
    name: string;
    icon: LucideIcon;
    /** The category's folder in `public/library`. */
    folder: string;
    sounds: (Omit<LibrarySound, "id" | "url"> & {
        /** The file's name inside the category's folder. */
        file: string;
    })[];
}

/**
 * Describes a category whose sounds are files in one folder of
 * `public/library`, and works out each sound's id and URL from its file.
 */
export const defineLibraryCategory = ({
    folder,
    sounds,
    ...category
}: CategoryDefinition): LibraryCategory => ({
    ...category,
    sounds: sounds.map(({ file, ...sound }) => ({
        ...sound,
        id: `${category.id}/${file}`,
        url: `/library/${folder}/${encodeURIComponent(file)}`,
    })),
});

const getExtension = (url: string) => url.match(/\.[^./]+$/)?.[0] ?? "";

/** Each sound is fetched once, and shared by previews and imports. */
const loadedFiles = new Map<string, Promise<File>>();

/**
 * Fetches a sound as a file named after it, so a region made from it takes
 * its name and a saved project keeps the audio under that name.
 */
export const loadLibrarySound = (sound: LibrarySound) => {
    let file = loadedFiles.get(sound.id);

    if (!file) {
        file = fetch(sound.url)
            .then(async (response) => {
                if (!response.ok) {
                    throw new Error(`Couldn't fetch ${sound.url}`);
                }

                const blob = await response.blob();

                return new File(
                    [blob],
                    `${sound.name}${getExtension(sound.url)}`,
                    { type: blob.type }
                );
            })
            .catch((error) => {
                // Lets a later attempt try again, as the failure may pass.
                loadedFiles.delete(sound.id);

                throw error;
            });
        loadedFiles.set(sound.id, file);
    }

    return file;
};
