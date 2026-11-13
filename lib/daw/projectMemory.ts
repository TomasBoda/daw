/**
 * Remembers which project is open, so a reload can open it again. Browsers
 * don't expose file paths, so it keeps the folder's or file's handle, which
 * only IndexedDB can store. Storage can be missing or blocked, as in a private window, so
 * every call fails quietly.
 */
export type RememberedProject =
    | { kind: "folder"; handle: FileSystemDirectoryHandle }
    /** A single-file archive, read only: saving makes it a folder. */
    | { kind: "file"; handle: FileSystemFileHandle }
    /** A project with no file to reopen: a new one, or one downloaded. */
    | { kind: "new" };

const DATABASE_NAME = "dawtx";
const STORE_NAME = "projects";
const OPEN_PROJECT_KEY = "open";

const openDatabase = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(DATABASE_NAME, 1);

        request.onupgradeneeded = () =>
            request.result.createObjectStore(STORE_NAME);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });

const withStore = async <T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => IDBRequest<T>
) => {
    const database = await openDatabase();

    try {
        return await new Promise<T>((resolve, reject) => {
            const request = run(
                database.transaction(STORE_NAME, mode).objectStore(STORE_NAME)
            );

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    } finally {
        database.close();
    }
};

export const rememberProject = async (project: RememberedProject) => {
    try {
        await withStore("readwrite", (store) =>
            store.put(project, OPEN_PROJECT_KEY)
        );
    } catch (error) {
        console.warn("Couldn't remember the open project", error);
    }
};

/** Forgets the remembered project, so the start dialog offers none. */
export const forgetProject = async () => {
    try {
        await withStore("readwrite", (store) => store.delete(OPEN_PROJECT_KEY));
    } catch (error) {
        console.warn("Couldn't forget the open project", error);
    }
};

/** Null when nothing was remembered, so the app starts a new project. */
export const recallProject = async (): Promise<RememberedProject | null> => {
    try {
        return (
            (await withStore<RememberedProject | undefined>(
                "readonly",
                (store) => store.get(OPEN_PROJECT_KEY)
            )) ?? null
        );
    } catch (error) {
        console.warn("Couldn't recall the open project", error);

        return null;
    }
};
