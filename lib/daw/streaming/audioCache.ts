import { DiskAudioSource } from "./audioSource";
import { sendToCacheWriter, writeChannels } from "./cacheWriter";

/**
 * Decoded audio kept on disk, in the origin private file system, so a song
 * plays without holding its audio in memory, and a project opens without
 * decoding again what it decoded last time. Each entry is named after its
 * file's content and the rate it was decoded at, and holds the samples, the
 * waveform outline, stretched copies and, for audio from outside a project
 * folder, a copy of the original file.
 */
const CACHE_FOLDER = "nocturne-audio-cache";
/** Raise when the format of the files changes, so old entries are redone. */
const CACHE_VERSION = 1;
const META_FILE = "meta.json";
const SAMPLES_FILE = "audio.pcm";
const WAVEFORM_FILE = "waveform.txt";
const ORIGINAL_FILE = "original";

/** A file's content key samples it this many times, rather than reading it all. */
const KEY_WINDOWS = 32;
const KEY_WINDOW_BYTES = 16 * 1024;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** Entries no open project has used for this long are deleted. */
const MAX_UNUSED_AGE = 14 * DAY;
/** Past this share of the browser's quota, older entries go first. */
const MAX_QUOTA_SHARE = 0.8;

interface CacheMeta {
    version: number;
    sampleRate: number;
    numberOfChannels: number;
    length: number;
    /** When a project last opened or imported it, for pruning. */
    lastUsed: number;
}

export interface CachedAudio {
    source: DiskAudioSource;
    waveform: string;
}

const getRoot = () => navigator.storage.getDirectory();

const getFolder = async (path: string[]) => {
    let folder = await getRoot();

    for (const name of path) {
        folder = await folder.getDirectoryHandle(name);
    }

    return folder;
};

const getEntryPath = (key: string, name: string) => [CACHE_FOLDER, key, name];

const readFile = async (path: string[]) =>
    (
        await (
            await getFolder(path.slice(0, -1))
        ).getFileHandle(path[path.length - 1])
    ).getFile();

const writeText = (path: string[], text: string) =>
    sendToCacheWriter({ type: "write", path, data: new Blob([text]) });

const removeFile = async (path: string[]) => {
    try {
        await (
            await getFolder(path.slice(0, -1))
        ).removeEntry(path[path.length - 1]);
    } catch (error) {
        if (!isNotFound(error)) {
            throw error;
        }
    }
};

const isNotFound = (error: unknown) =>
    error instanceof DOMException && error.name === "NotFoundError";

const toHex = (bytes: ArrayBuffer) =>
    [...new Uint8Array(bytes)]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");

let availability: Promise<boolean> | null = null;

/**
 * Whether audio can be cached on disk. Without that, as in some private
 * windows, audio stays in memory as it always did.
 */
export const isAudioCacheAvailable = () => {
    availability ??= (async () => {
        if (
            typeof navigator === "undefined" ||
            !navigator.storage?.getDirectory ||
            typeof Worker === "undefined"
        ) {
            return false;
        }

        try {
            const path = [CACHE_FOLDER, ".probe"];

            await writeText(path, "ok");

            const isWorking = (await (await readFile(path)).text()) === "ok";

            // Asks the browser not to clear the cache under storage pressure.
            navigator.storage.persist?.().catch(() => false);

            return isWorking;
        } catch (error) {
            console.warn(
                "Audio can't be cached on disk, so it stays in memory",
                error
            );

            return false;
        }
    })();

    return availability;
};

/**
 * Names a file's decoded audio by its size and a sample of its bytes, which
 * any real change to an audio file alters, without reading all of it.
 */
export const getAudioKey = async (file: Blob, sampleRate: number) => {
    const parts: BlobPart[] = [`${file.size}:`];

    if (file.size <= KEY_WINDOWS * KEY_WINDOW_BYTES) {
        parts.push(file);
    } else {
        for (let index = 0; index < KEY_WINDOWS; index++) {
            const start = Math.floor(
                (index * (file.size - KEY_WINDOW_BYTES)) / (KEY_WINDOWS - 1)
            );

            parts.push(file.slice(start, start + KEY_WINDOW_BYTES));
        }
    }

    const digest = await crypto.subtle.digest(
        "SHA-256",
        await new Blob(parts).arrayBuffer()
    );

    return `${toHex(digest).slice(0, 40)}-${sampleRate}`;
};

const locks = new Map<string, Promise<unknown>>();

/**
 * Runs tasks on one entry one after another, so two imports of the same
 * audio never write the same files at once.
 */
export const withCacheLock = <T>(key: string, task: () => Promise<T>) => {
    const run = (locks.get(key) ?? Promise.resolve()).then(task);
    const settled = run.catch(() => undefined);

    locks.set(key, settled);
    settled.then(() => {
        if (locks.get(key) === settled) {
            locks.delete(key);
        }
    });

    return run;
};

const createSource = (
    file: File,
    meta: Omit<CacheMeta, "lastUsed" | "version">
) =>
    file.size === meta.length * meta.numberOfChannels * 4
        ? new DiskAudioSource(
              file,
              meta.sampleRate,
              meta.numberOfChannels,
              meta.length
          )
        : null;

/**
 * Marks an entry as used, for pruning. At most hourly, as it rewrites a file,
 * and under the entry's lock, so nothing reads the file half-written.
 */
const touch = (key: string, meta: CacheMeta) => {
    if (Date.now() - meta.lastUsed < HOUR) {
        return;
    }

    withCacheLock(key, () =>
        writeText(
            getEntryPath(key, META_FILE),
            JSON.stringify({ ...meta, lastUsed: Date.now() })
        )
    ).catch((error: unknown) =>
        console.warn("Couldn't mark cached audio as used", error)
    );
};

const readMeta = async (key: string) =>
    JSON.parse(
        await (await readFile(getEntryPath(key, META_FILE))).text()
    ) as CacheMeta;

/**
 * The cached audio for `key`, or null if there is none or it's incomplete.
 * The meta file is written last, so its presence means the rest is whole.
 */
export const readCachedAudio = async (
    key: string,
    sampleRate: number
): Promise<CachedAudio | null> => {
    try {
        const meta = await readMeta(key);

        if (meta.version !== CACHE_VERSION || meta.sampleRate !== sampleRate) {
            return null;
        }

        const source = createSource(
            await readFile(getEntryPath(key, SAMPLES_FILE)),
            meta
        );

        if (!source) {
            return null;
        }

        const waveform = await (
            await readFile(getEntryPath(key, WAVEFORM_FILE))
        ).text();

        touch(key, meta);

        return { source, waveform };
    } catch (error) {
        if (!isNotFound(error)) {
            console.warn("Couldn't read cached audio", error);
        }

        return null;
    }
};

/** Stores decoded audio and its waveform, and returns it read from disk. */
export const writeCachedAudio = async (
    key: string,
    buffer: AudioBuffer,
    waveform: string
): Promise<CachedAudio> => {
    const meta: CacheMeta = {
        version: CACHE_VERSION,
        sampleRate: buffer.sampleRate,
        numberOfChannels: buffer.numberOfChannels,
        length: buffer.length,
        lastUsed: Date.now(),
    };

    // Until the new meta file is written, the entry counts as incomplete.
    await removeFile(getEntryPath(key, META_FILE));
    await writeChannels(
        getEntryPath(key, SAMPLES_FILE),
        Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
            buffer.getChannelData(channel)
        )
    );
    await writeText(getEntryPath(key, WAVEFORM_FILE), waveform);
    await writeText(getEntryPath(key, META_FILE), JSON.stringify(meta));

    const source = createSource(
        await readFile(getEntryPath(key, SAMPLES_FILE)),
        meta
    );

    if (!source) {
        throw new Error("The cached audio was cut short");
    }

    return { source, waveform };
};

/**
 * A copy of a file from outside the project folder, which may change or
 * vanish on disk. It's read from the cache, so it takes no memory, under the
 * original's name.
 */
export const cacheOriginal = async (key: string, file: File) => {
    const path = getEntryPath(key, ORIGINAL_FILE);
    let stored = await readFile(path).catch(() => null);

    // A copy cut short by a closed tab is smaller than its original.
    if (stored?.size !== file.size) {
        await sendToCacheWriter({ type: "write", path, data: file });
        stored = await readFile(path);
    }

    return new File([stored], file.name, {
        type: file.type,
        lastModified: file.lastModified,
    });
};

const getStretchName = (stretch: number) => `stretch-${stretch}`;

interface StretchMeta {
    length: number;
}

/** A stretched copy of the entry's audio, if it was rendered before. */
export const readCachedStretch = async (
    key: string,
    stretch: number,
    sampleRate: number,
    numberOfChannels: number
) => {
    const name = getStretchName(stretch);

    try {
        const { length } = JSON.parse(
            await (await readFile(getEntryPath(key, `${name}.json`))).text()
        ) as StretchMeta;

        return createSource(await readFile(getEntryPath(key, `${name}.pcm`)), {
            sampleRate,
            numberOfChannels,
            length,
        });
    } catch (error) {
        if (!isNotFound(error)) {
            console.warn("Couldn't read cached stretched audio", error);
        }

        return null;
    }
};

export const writeCachedStretch = async (
    key: string,
    stretch: number,
    channels: Float32Array[],
    sampleRate: number
) => {
    const name = getStretchName(stretch);
    const length = channels[0].length;

    await removeFile(getEntryPath(key, `${name}.json`));
    await writeChannels(getEntryPath(key, `${name}.pcm`), channels);
    await writeText(
        getEntryPath(key, `${name}.json`),
        JSON.stringify({ length } satisfies StretchMeta)
    );

    const source = createSource(
        await readFile(getEntryPath(key, `${name}.pcm`)),
        { sampleRate, numberOfChannels: channels.length, length }
    );

    if (!source) {
        throw new Error("The cached stretched audio was cut short");
    }

    return source;
};

interface EntryInfo {
    key: string;
    lastUsed: number;
    bytes: number;
}

const getEntryInfo = async (
    key: string,
    folder: FileSystemDirectoryHandle
): Promise<EntryInfo> => {
    let bytes = 0;
    let lastWritten = 0;

    for await (const handle of folder.values()) {
        if (handle.kind === "file") {
            const file = await (handle as FileSystemFileHandle).getFile();

            bytes += file.size;
            lastWritten = Math.max(lastWritten, file.lastModified);
        }
    }

    // An entry still being written has no meta file yet.
    const lastUsed = await readMeta(key).then(
        (meta) => meta.lastUsed,
        () => lastWritten
    );

    return { key, lastUsed: Math.max(lastUsed, lastWritten), bytes };
};

/**
 * Deletes the whole cache, in use or not, so the app's storage starts over.
 * Nothing may be reading from it, so the caller empties the song first. It
 * reloads the page after, as this module has already found the cache to be
 * there and wouldn't set it up again.
 */
export const clearAudioCache = async () => {
    if (typeof navigator === "undefined" || !navigator.storage?.getDirectory) {
        return;
    }

    try {
        await (await getRoot()).removeEntry(CACHE_FOLDER, { recursive: true });
    } catch (error) {
        if (!isNotFound(error)) {
            throw error;
        }
    }
};

/**
 * Deletes entries no project has used for weeks, and older ones first while
 * the cache takes most of the browser's storage quota. Entries in `inUse`,
 * or being written, are kept.
 */
export const pruneAudioCache = async (inUse: Set<string>) => {
    if (!(await isAudioCacheAvailable())) {
        return;
    }

    const cache = await getFolder([CACHE_FOLDER]);
    const entries: EntryInfo[] = [];

    for await (const [key, handle] of cache.entries()) {
        if (handle.kind === "directory" && !inUse.has(key) && !locks.has(key)) {
            entries.push(
                await getEntryInfo(key, handle as FileSystemDirectoryHandle)
            );
        }
    }

    const now = Date.now();
    const remove = (entry: EntryInfo) =>
        cache.removeEntry(entry.key, { recursive: true });
    const kept: EntryInfo[] = [];

    for (const entry of entries) {
        if (now - entry.lastUsed > MAX_UNUSED_AGE) {
            await remove(entry);
        } else {
            kept.push(entry);
        }
    }

    const { usage = 0, quota = Infinity } = await navigator.storage.estimate();
    let excess = usage - quota * MAX_QUOTA_SHARE;

    // Never one used today, which another tab may have open.
    for (const entry of kept.sort((a, b) => a.lastUsed - b.lastUsed)) {
        if (excess <= 0 || now - entry.lastUsed < DAY) {
            break;
        }

        await remove(entry);
        excess -= entry.bytes;
    }
};
