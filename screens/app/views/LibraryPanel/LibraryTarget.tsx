import type { Track } from "@/lib/daw/tracks";
import { CSSProperties } from "react";

interface LibraryTargetProps {
    /** Says what happens, such as "Adds to". */
    action: string;
    track: Track;
    /** Finishes the sentence after the track, if it needs to. */
    after?: string;
}

/** The library footer's sentence naming the track an add goes to. */
export const LibraryTarget = ({ action, track, after }: LibraryTargetProps) => (
    <>
        <span>{action}</span>

        <span
            aria-hidden
            className="size-2 shrink-0 rounded-full bg-(--track)"
            style={{ "--track": track.color } as CSSProperties}
        />

        <span className="min-w-0 truncate font-medium text-foreground/85">
            {track.name}
        </span>

        {after && (
            <span className="ml-auto shrink-0 text-faint-foreground">
                {after}
            </span>
        )}
    </>
);
