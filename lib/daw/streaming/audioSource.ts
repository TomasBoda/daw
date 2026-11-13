/**
 * Audio a region plays, read a block at a time instead of being held whole in
 * memory. A song's decoded audio is far larger than its files (a 4-minute
 * stereo track is about 90 MB as 32-bit floats), so dozens of tracks would
 * otherwise need gigabytes of memory.
 */

/** Frames in each block: about 0.7 s at 48 kHz. */
export const BLOCK_FRAMES = 32768;
/**
 * Each block runs this many frames into the next. Both are faded across the
 * overlap so they sum to exactly the original audio, which leaves no seam even
 * where a block is resampled or starts between two samples.
 */
export const BLOCK_OVERLAP = 128;
/** Recently read blocks kept for replays and loop repeats. */
const BLOCK_CACHE_BYTES = 128 * 1024 * 1024;

export interface AudioSource {
    readonly sampleRate: number;
    readonly numberOfChannels: number;
    /** In frames. */
    readonly length: number;
    readonly duration: number;
    /**
     * Frames `index * BLOCK_FRAMES` up to `BLOCK_OVERLAP` frames into the
     * next block, with the overlaps' fades applied.
     */
    readBlock(index: number): Promise<AudioBuffer>;
    /** The whole audio, one array per channel, which the caller owns. */
    readAll(): Promise<Float32Array[]>;
}

/** The first block that holds the audio at `seconds`, overlap included. */
export const getFirstBlock = (source: AudioSource, seconds: number) =>
    Math.max(
        0,
        Math.floor((seconds * source.sampleRate - BLOCK_OVERLAP) / BLOCK_FRAMES)
    );

export const getBlockCount = (source: AudioSource) =>
    Math.ceil(source.length / BLOCK_FRAMES);

export const getBlockStart = (source: AudioSource, index: number) =>
    (index * BLOCK_FRAMES) / source.sampleRate;

const getBlockFrames = (length: number, index: number) => {
    const start = index * BLOCK_FRAMES;

    return {
        start,
        end: Math.min(length, start + BLOCK_FRAMES + BLOCK_OVERLAP),
    };
};

/**
 * Frames at each end of an overlap where only one block sounds. When Chrome
 * resamples a block, as when a bounce's rate differs from the audio's, it
 * starts one output sample early and ends one short, so those samples must
 * be silent in the block they belong to.
 */
const FADE_GUARD = 4;

/** How far into the overlap the incoming block has faded in, 0 to 1. */
const getFadeIn = (frame: number) =>
    Math.min(
        Math.max(
            (frame + 1 - FADE_GUARD) / (BLOCK_OVERLAP - 2 * FADE_GUARD),
            0
        ),
        1
    );

/**
 * Fades the block's head in and its tail out across the overlaps. The gains
 * at each overlap frame add up to 1, and the tail ends in silence, so nothing
 * is lost where playback stops short of a block's end.
 */
const fadeOverlaps = (block: AudioBuffer, index: number, length: number) => {
    const tail = Math.min(BLOCK_OVERLAP, length - (index + 1) * BLOCK_FRAMES);

    for (let channel = 0; channel < block.numberOfChannels; channel++) {
        const samples = block.getChannelData(channel);

        if (index > 0) {
            for (let i = 0; i < BLOCK_OVERLAP && i < samples.length; i++) {
                samples[i] *= getFadeIn(i);
            }
        }

        for (let i = 0; i < tail; i++) {
            samples[BLOCK_FRAMES + i] *= 1 - getFadeIn(i);
        }
    }
};

let nextSourceId = 1;
const blockCache = new Map<
    string,
    { block: Promise<AudioBuffer>; bytes: number }
>();
let cachedBytes = 0;

/** Forgets every cached block, as when a project closes. */
export const clearBlockCache = () => {
    blockCache.clear();
    cachedBytes = 0;
};

const rememberBlock = (
    key: string,
    block: Promise<AudioBuffer>,
    bytes: number
) => {
    blockCache.set(key, { block, bytes });
    cachedBytes += bytes;

    // The map keeps insertion order, and a hit moves a block to the end.
    for (const [oldest, entry] of blockCache) {
        if (cachedBytes <= BLOCK_CACHE_BYTES) {
            break;
        }

        blockCache.delete(oldest);
        cachedBytes -= entry.bytes;
    }
};

abstract class BlockSource implements AudioSource {
    private readonly id = nextSourceId++;

    constructor(
        readonly sampleRate: number,
        readonly numberOfChannels: number,
        readonly length: number
    ) {}

    get duration() {
        return this.length / this.sampleRate;
    }

    readBlock(index: number) {
        const key = `${this.id}:${index}`;
        const cached = blockCache.get(key);

        if (cached) {
            blockCache.delete(key);
            blockCache.set(key, cached);

            return cached.block;
        }

        const { start, end } = getBlockFrames(this.length, index);
        const block = this.readFrames(start, end).then((channels) => {
            const buffer = new AudioBuffer({
                length: end - start,
                numberOfChannels: this.numberOfChannels,
                sampleRate: this.sampleRate,
            });

            channels.forEach((samples, channel) =>
                buffer.copyToChannel(samples, channel)
            );
            fadeOverlaps(buffer, index, this.length);

            return buffer;
        });

        // A failed read is tried again next time rather than remembered.
        block.catch(() => {
            if (blockCache.get(key)?.block === block) {
                blockCache.delete(key);
                cachedBytes -= (end - start) * this.numberOfChannels * 4;
            }
        });
        rememberBlock(key, block, (end - start) * this.numberOfChannels * 4);

        return block;
    }

    readAll() {
        return this.readFrames(0, this.length);
    }

    /** Frames `start` to `end` of each channel, in new arrays. */
    protected abstract readFrames(
        start: number,
        end: number
    ): Promise<Float32Array<ArrayBuffer>[]>;
}

/**
 * Audio in a file of raw 32-bit floats, one channel after another, read only
 * as it plays.
 */
export class DiskAudioSource extends BlockSource {
    constructor(
        private file: Blob,
        sampleRate: number,
        numberOfChannels: number,
        length: number
    ) {
        super(sampleRate, numberOfChannels, length);
    }

    protected readFrames(start: number, end: number) {
        return Promise.all(
            Array.from(
                { length: this.numberOfChannels },
                async (_, channel) => {
                    const offset = channel * this.length;
                    const bytes = await this.file
                        .slice((offset + start) * 4, (offset + end) * 4)
                        .arrayBuffer();

                    return new Float32Array(bytes);
                }
            )
        );
    }
}

/**
 * Audio kept whole in memory, for browsers that can't store it on disk. It
 * plays through the same blocks, so playback works the same either way.
 */
export class MemoryAudioSource extends BlockSource {
    constructor(private buffer: AudioBuffer) {
        super(buffer.sampleRate, buffer.numberOfChannels, buffer.length);
    }

    protected readFrames(start: number, end: number) {
        return Promise.resolve(
            Array.from({ length: this.numberOfChannels }, (_, channel) =>
                this.buffer.getChannelData(channel).slice(start, end)
            )
        );
    }
}

/** An `AudioBuffer` holding these channels. */
export const createAudioBuffer = (
    channels: Float32Array<ArrayBuffer>[],
    sampleRate: number
) => {
    const buffer = new AudioBuffer({
        length: channels[0].length,
        numberOfChannels: channels.length,
        sampleRate,
    });

    channels.forEach((samples, channel) =>
        buffer.copyToChannel(samples, channel)
    );

    return buffer;
};
