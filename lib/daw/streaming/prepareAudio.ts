import { stretchChannels } from "../stretch/stretchAudio";
import { createWaveform } from "../waveform";
import {
    cacheOriginal,
    getAudioKey,
    isAudioCacheAvailable,
    readCachedAudio,
    readCachedStretch,
    withCacheLock,
    writeCachedAudio,
    writeCachedStretch,
} from "./audioCache";
import {
    createAudioBuffer,
    MemoryAudioSource,
    type AudioSource,
} from "./audioSource";

/** Audio ready to play, and what a save needs of it. */
export interface PreparedAudio {
    /**
     * The file a save copies: the project folder's own, or a copy of one
     * from elsewhere, which may change or vanish on disk.
     */
    file: File;
    source: AudioSource;
    waveform: string;
    /** Its entry in the disk cache, or null when it is held in memory. */
    cacheKey: string | null;
}

/** Runs at most `limit` tasks at once, the rest waiting their turn. */
const createLimiter = (limit: number) => {
    let active = 0;
    const waiting: (() => void)[] = [];

    return async <T>(task: () => Promise<T>) => {
        if (active < limit) {
            active++;
        } else {
            // A finishing task hands its place straight to the next.
            await new Promise<void>((resolve) => waiting.push(resolve));
        }

        try {
            return await task();
        } finally {
            const next = waiting.shift();

            if (next) {
                next();
            } else {
                active--;
            }
        }
    };
};

/**
 * Decoding holds a whole file and its decoded audio in memory, so only a
 * couple run at once, however many files a project opens.
 */
const decodeLimit = createLimiter(2);
/** Stretching holds the audio and its stretched copy, so one at a time. */
const stretchLimit = createLimiter(1);

/** A file that can't be read or decoded, which no fallback can help. */
class UnreadableAudio {
    constructor(readonly error: unknown) {}
}

type Decode = (bytes: ArrayBuffer) => Promise<AudioBuffer>;

interface PrepareOptions {
    /** Whether the file is the project folder's own, which never changes. */
    isOwned: boolean;
    /** The rate audio is decoded at and plays at. */
    sampleRate: number;
    decode: Decode;
}

const decodeFile = async (file: File, decode: Decode) => {
    try {
        return await decode(await file.arrayBuffer());
    } catch (error) {
        throw new UnreadableAudio(error);
    }
};

const prepareCached = async (
    file: File,
    key: string,
    { isOwned, sampleRate, decode }: PrepareOptions
): Promise<PreparedAudio> => {
    const cached =
        (await readCachedAudio(key, sampleRate)) ??
        (await decodeLimit(async () => {
            const buffer = await decodeFile(file, decode);

            return writeCachedAudio(key, buffer, createWaveform(buffer));
        }));

    return {
        file: isOwned ? file : await cacheOriginal(key, file),
        source: cached.source,
        waveform: cached.waveform,
        cacheKey: key,
    };
};

const prepareInMemory = (file: File, { isOwned, decode }: PrepareOptions) =>
    decodeLimit(async (): Promise<PreparedAudio> => {
        const bytes = await file.arrayBuffer();
        // Decoding empties `bytes`, so this has to be copied before that.
        const stored = isOwned
            ? file
            : new File([bytes], file.name, { type: file.type });
        const buffer = await decode(bytes);

        return {
            file: stored,
            source: new MemoryAudioSource(buffer),
            waveform: createWaveform(buffer),
            cacheKey: null,
        };
    });

/**
 * Makes a file playable. Its decoded audio goes to the disk cache, or comes
 * from there when it was decoded before, and plays from disk. Where the
 * cache can't be used, it is decoded into memory instead. Rejects if the file
 * can't be read or decoded.
 */
export const prepareAudio = async (
    file: File,
    options: PrepareOptions
): Promise<PreparedAudio> => {
    const key = (await isAudioCacheAvailable())
        ? await getAudioKey(file, options.sampleRate).catch(() => null)
        : null;

    if (key) {
        try {
            return await withCacheLock(key, () =>
                prepareCached(file, key, options)
            );
        } catch (error) {
            if (error instanceof UnreadableAudio) {
                throw error.error;
            }

            console.warn(
                "Couldn't cache audio on disk, so it stays in memory",
                error
            );
        }
    }

    return prepareInMemory(file, options);
};

/**
 * A copy of the audio at `stretch` times its length, with its pitch kept,
 * from the cache when it was rendered before.
 */
export const prepareStretchedAudio = async (
    audio: Pick<PreparedAudio, "source" | "cacheKey">,
    stretch: number
): Promise<AudioSource> => {
    const { source, cacheKey } = audio;

    if (cacheKey) {
        const cached = await withCacheLock(cacheKey, () =>
            readCachedStretch(
                cacheKey,
                stretch,
                source.sampleRate,
                source.numberOfChannels
            )
        );

        if (cached) {
            return cached;
        }
    }

    return stretchLimit(async () => {
        const channels = await stretchChannels(
            await source.readAll(),
            source.sampleRate,
            stretch
        );

        if (cacheKey) {
            try {
                return await withCacheLock(cacheKey, () =>
                    writeCachedStretch(
                        cacheKey,
                        stretch,
                        channels,
                        source.sampleRate
                    )
                );
            } catch (error) {
                console.warn(
                    "Couldn't cache stretched audio on disk, so it stays in memory",
                    error
                );
            }
        }

        return new MemoryAudioSource(
            createAudioBuffer(channels, source.sampleRate)
        );
    });
};
