import { useDaw } from "@/hooks/useDaw";
import { LIBRARY_CATEGORIES } from "@/lib/daw/library/registry";
import { CSSProperties, useEffect, useState } from "react";
import { LibraryCategoryList } from "./LibraryCategoryList";
import { LibrarySoundRow } from "./LibrarySoundRow";

const SECTION_LABEL_CLASS =
    "text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase";

/**
 * The sound library, left of the track headers: categories on the left and
 * the chosen category's sounds on the right, to preview and add to a track.
 */
export const LibraryPanel = () => {
    const { tracks, selectedTrackId, stopLibraryPreview } = useDaw();
    const [categoryId, setCategoryId] = useState(LIBRARY_CATEGORIES[0]?.id);

    const category = LIBRARY_CATEGORIES.find(({ id }) => id === categoryId);
    const selectedTrack = tracks.find(({ id }) => id === selectedTrackId);
    const targetTrack =
        selectedTrack && !selectedTrack.isMaster ? selectedTrack : null;

    // A preview has nothing left to stop it once the library closes.
    useEffect(() => stopLibraryPreview, [stopLibraryPreview]);

    return (
        <aside className="flex w-96 shrink-0 flex-col border-r border-black/50 bg-surface shadow-[1px_0_0_oklch(1_0_0/0.04)]">
            <div className="flex min-h-0 flex-1">
                <nav className="flex w-36 shrink-0 flex-col border-r border-white/5">
                    {/* As tall as the Tracks header, so their edges line up. */}
                    <div className="flex h-11.5 shrink-0 items-center border-b px-3 shadow-[0_1px_0_oklch(0_0_0/0.3)]">
                        <span className={SECTION_LABEL_CLASS}>Library</span>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto">
                        <LibraryCategoryList
                            categories={LIBRARY_CATEGORIES}
                            selectedId={categoryId}
                            onSelect={setCategoryId}
                        />
                    </div>
                </nav>

                <section className="flex min-w-0 flex-1 flex-col">
                    <div className="flex h-11.5 shrink-0 items-center gap-2 border-b px-3 shadow-[0_1px_0_oklch(0_0_0/0.3)]">
                        <span className={SECTION_LABEL_CLASS}>
                            {category?.name ?? "Sounds"}
                        </span>

                        <span className="font-mono text-[10px] text-faint-foreground">
                            {category?.sounds.length ?? 0}
                        </span>
                    </div>

                    {/* The timeline canvas's shade, as the sounds go onto it. */}
                    <div className="min-h-0 flex-1 overflow-y-auto bg-background">
                        {category && category.sounds.length > 0 ? (
                            <ul className="flex flex-col gap-0.5 p-1.5">
                                {category.sounds.map((sound) => (
                                    <LibrarySoundRow
                                        key={sound.id}
                                        sound={sound}
                                        targetTrack={targetTrack}
                                    />
                                ))}
                            </ul>
                        ) : (
                            <p className="p-4 text-xs text-faint-foreground">
                                No sounds here yet.
                            </p>
                        )}
                    </div>
                </section>
            </div>

            <div className="flex h-8 shrink-0 items-center gap-2 border-t border-white/5 px-3 text-[11px] text-muted-foreground">
                {targetTrack ? (
                    <>
                        <span>Adds to</span>

                        <span
                            aria-hidden
                            className="size-2 shrink-0 rounded-full bg-(--track)"
                            style={
                                {
                                    "--track": targetTrack.color,
                                } as CSSProperties
                            }
                        />

                        <span className="min-w-0 truncate font-medium text-foreground/85">
                            {targetTrack.name}
                        </span>

                        <span className="ml-auto shrink-0 text-faint-foreground">
                            at the playhead
                        </span>
                    </>
                ) : (
                    <span>Select a track to add sounds to it</span>
                )}
            </div>
        </aside>
    );
};
