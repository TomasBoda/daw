import { LIBRARY_CATEGORIES } from "@/lib/daw/library/registry";
import { canHoldRegions, type Track } from "@/lib/daw/tracks";
import { useState } from "react";
import { LibraryBrowser } from "./LibraryBrowser";
import { LibrarySoundRow } from "./LibrarySoundRow";
import { LibraryTarget } from "./LibraryTarget";

interface SoundBrowserProps {
    /** The main selected track, if it isn't the master. */
    selectedTrack: Track | null;
}

/** The library's Sounds tab: audio files to preview and add to a track. */
export const SoundBrowser = ({ selectedTrack }: SoundBrowserProps) => {
    const [categoryId, setCategoryId] = useState(LIBRARY_CATEGORIES[0]?.id);

    const category = LIBRARY_CATEGORIES.find(({ id }) => id === categoryId);
    const targetTrack =
        selectedTrack && canHoldRegions(selectedTrack, "audio")
            ? selectedTrack
            : null;

    return (
        <LibraryBrowser
            categories={LIBRARY_CATEGORIES.map(
                ({ id, name, icon, sounds }) => ({
                    id,
                    name,
                    icon,
                    count: sounds.length,
                })
            )}
            selectedId={categoryId}
            onSelect={setCategoryId}
            emptyText="No sounds here yet."
            footer={
                targetTrack ? (
                    <LibraryTarget
                        action="Adds to"
                        track={targetTrack}
                        after="at the playhead"
                    />
                ) : (
                    <span>
                        {selectedTrack
                            ? "Select an audio track to add sounds to it"
                            : "Select a track to add sounds to it"}
                    </span>
                )
            }
        >
            {(category?.sounds ?? []).map((sound) => (
                <LibrarySoundRow
                    key={sound.id}
                    sound={sound}
                    targetTrack={targetTrack}
                />
            ))}
        </LibraryBrowser>
    );
};
