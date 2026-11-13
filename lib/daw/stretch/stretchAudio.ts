import type { StretchRequest, StretchResponse } from "./stretch.worker";

interface Pending {
    resolve: (channels: Float32Array[]) => void;
    reject: (error: unknown) => void;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

const getWorker = () => {
    if (!worker) {
        worker = new Worker(new URL("./stretch.worker.ts", import.meta.url), {
            type: "module",
        });
        worker.onmessage = ({ data }: MessageEvent<StretchResponse>) => {
            pending.get(data.id)?.resolve(data.channels);
            pending.delete(data.id);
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
 * Renders `channels` at `ratio` times their length, with their pitch kept, on
 * a worker so the page stays responsive. The arrays are handed to the worker,
 * which empties them, so pass copies of anything still in use.
 */
export const stretchChannels = (
    channels: Float32Array[],
    sampleRate: number,
    ratio: number
) => {
    const id = nextId++;
    const request: StretchRequest = { id, channels, sampleRate, ratio };

    return new Promise<Float32Array<ArrayBuffer>[]>((resolve, reject) => {
        pending.set(id, {
            resolve: (stretched) =>
                resolve(stretched as Float32Array<ArrayBuffer>[]),
            reject,
        });
        getWorker().postMessage(
            request,
            channels.map(({ buffer: bytes }) => bytes as ArrayBuffer)
        );
    });
};
