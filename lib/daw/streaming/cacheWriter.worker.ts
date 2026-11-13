/**
 * Writes the audio cache's files. Only a worker can open files in the origin
 * private file system with a synchronous handle, which every browser with that
 * file system supports, and writing hundreds of megabytes there keeps the page
 * responsive.
 */

/** The parts of `FileSystemSyncAccessHandle`, which only workers have. */
interface SyncAccessHandle {
    write(buffer: ArrayBufferView, options?: { at?: number }): number;
    truncate(size: number): void;
    flush(): void;
    close(): void;
}

export type CacheWriterRequest = { id: number } & (
    | { type: "open"; path: string[] }
    | { type: "append"; path: string[]; data: ArrayBuffer }
    | { type: "close"; path: string[] }
    | { type: "write"; path: string[]; data: Blob }
);

export interface CacheWriterResponse {
    id: number;
    error?: string;
}

interface OpenFile {
    handle: SyncAccessHandle;
    position: number;
}

const openFiles = new Map<string, OpenFile>();

const openFile = async (path: string[]): Promise<OpenFile> => {
    let folder = await navigator.storage.getDirectory();

    for (const name of path.slice(0, -1)) {
        folder = await folder.getDirectoryHandle(name, { create: true });
    }

    const file = await folder.getFileHandle(path[path.length - 1], {
        create: true,
    });
    const handle = await (
        file as unknown as {
            createSyncAccessHandle: () => Promise<SyncAccessHandle>;
        }
    ).createSyncAccessHandle();

    handle.truncate(0);

    return { handle, position: 0 };
};

const getOpenFile = (path: string[]) => {
    const open = openFiles.get(path.join("/"));

    if (!open) {
        throw new Error(`${path.join("/")} isn't open`);
    }

    return open;
};

const append = (open: OpenFile, bytes: Uint8Array) => {
    let written = 0;

    while (written < bytes.byteLength) {
        written += open.handle.write(bytes.subarray(written), {
            at: open.position + written,
        });
    }

    open.position += written;
};

const close = (key: string) => {
    const open = openFiles.get(key);

    if (open) {
        openFiles.delete(key);
        open.handle.flush();
        open.handle.close();
    }
};

const handle = async (request: CacheWriterRequest) => {
    const key = "path" in request ? request.path.join("/") : "";

    switch (request.type) {
        case "open":
            close(key);
            openFiles.set(key, await openFile(request.path));
            break;
        case "append":
            append(getOpenFile(request.path), new Uint8Array(request.data));
            break;
        case "close":
            close(key);
            break;
        case "write": {
            close(key);

            const open = await openFile(request.path);

            openFiles.set(key, open);

            try {
                const reader = request.data.stream().getReader();

                for (;;) {
                    const { done, value } = await reader.read();

                    if (done) {
                        break;
                    }

                    append(open, value);
                }
            } finally {
                close(key);
            }

            break;
        }
    }
};

self.onmessage = async ({ data }: MessageEvent<CacheWriterRequest>) => {
    const response: CacheWriterResponse = { id: data.id };

    try {
        await handle(data);
    } catch (error) {
        response.error = error instanceof Error ? error.message : String(error);

        if ("path" in data) {
            try {
                close(data.path.join("/"));
            } catch {
                // Already unusable, so there's nothing left to release.
            }
        }
    }

    self.postMessage(response);
};
