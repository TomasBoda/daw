export { cn } from "cn";

/** Whether keys pressed here type text, so shortcuts must leave them be. */
export const isTextEntry = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    (target.isContentEditable ||
        target.matches("textarea, input:not([type=range]):not([type=file])"));

/**
 * Resolves like `promise`, or with `fallback` once `ms` have passed without
 * an answer, so a browser API that never settles can't hold the app up.
 */
export const withTimeout = <T>(
    promise: Promise<T>,
    ms: number,
    fallback: () => T
): Promise<T> =>
    new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(fallback()), ms);

        promise.then(
            (value) => {
                clearTimeout(timer);
                resolve(value);
            },
            (error: unknown) => {
                clearTimeout(timer);
                reject(error);
            }
        );
    });
