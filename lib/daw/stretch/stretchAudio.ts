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
 * Renders a copy of `buffer` at `ratio` times its length, with its pitch kept,
 * on a worker so the page stays responsive.
 */
export const stretchAudio = (buffer: AudioBuffer, ratio: number) => {
    const id = nextId++;
    // Copies, as the originals stay in use and transferring would empty them.
    const channels = Array.from(
        { length: buffer.numberOfChannels },
        (_, index) => buffer.getChannelData(index).slice()
    );
    const request: StretchRequest = {
        id,
        channels,
        sampleRate: buffer.sampleRate,
        ratio,
    };

    return new Promise<AudioBuffer>((resolve, reject) => {
        const finish = (stretched: Float32Array[]) => {
            const result = new AudioBuffer({
                numberOfChannels: stretched.length,
                length: stretched[0].length,
                sampleRate: buffer.sampleRate,
            });

            stretched.forEach((channel, index) =>
                result.copyToChannel(
                    channel as Float32Array<ArrayBuffer>,
                    index
                )
            );
            resolve(result);
        };

        pending.set(id, { resolve: finish, reject });
        getWorker().postMessage(
            request,
            channels.map(({ buffer: bytes }) => bytes)
        );
    });
};
