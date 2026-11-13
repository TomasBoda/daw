import type {
    CacheWriterRequest,
    CacheWriterResponse,
} from "./cacheWriter.worker";

type Request = CacheWriterRequest extends infer R
    ? R extends CacheWriterRequest
        ? Omit<R, "id">
        : never
    : never;

interface Pending {
    resolve: () => void;
    reject: (error: unknown) => void;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

const getWorker = () => {
    if (!worker) {
        worker = new Worker(
            new URL("./cacheWriter.worker.ts", import.meta.url),
            {
                type: "module",
            }
        );
        worker.onmessage = ({ data }: MessageEvent<CacheWriterResponse>) => {
            const request = pending.get(data.id);

            pending.delete(data.id);

            if (data.error === undefined) {
                request?.resolve();
            } else {
                request?.reject(new Error(data.error));
            }
        };
        // A crashed worker answers nothing, so every request still waiting
        // fails, and the next one starts a fresh worker.
        worker.onerror = (event) => {
            pending.forEach(({ reject }) => reject(event));
            pending.clear();
            worker?.terminate();
            worker = null;
        };
    }

    return worker;
};

/**
 * Sends one request to the cache writer. Requests for the same file must
 * wait for each other, as the worker handles them as they come.
 */
export const sendToCacheWriter = (
    request: Request,
    transfer: Transferable[] = []
) => {
    const id = nextId++;

    return new Promise<void>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        getWorker().postMessage({ ...request, id }, transfer);
    });
};

/** Bytes per write, so a large file never needs a second copy in memory. */
const WRITE_FRAMES = 1 << 20;

/**
 * Writes channels as raw 32-bit floats, one channel after another, which is
 * how `DiskAudioSource` reads them.
 */
export const writeChannels = async (
    path: string[],
    channels: Float32Array[],
    /** Whether the arrays may be handed over, which empties them. */
    canTransfer = false
) => {
    await sendToCacheWriter({ type: "open", path });

    try {
        for (const samples of channels) {
            if (
                canTransfer &&
                samples.byteLength === samples.buffer.byteLength
            ) {
                const data = samples.buffer as ArrayBuffer;

                await sendToCacheWriter({ type: "append", path, data }, [data]);
                continue;
            }

            for (let start = 0; start < samples.length; start += WRITE_FRAMES) {
                const data = samples.slice(start, start + WRITE_FRAMES).buffer;

                await sendToCacheWriter({ type: "append", path, data }, [data]);
            }
        }
    } finally {
        await sendToCacheWriter({ type: "close", path });
    }
};
