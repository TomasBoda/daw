import { SegmentedControl } from "@/components/SegmentedControl";
import { useDaw } from "@/hooks/useDaw";
import type { TrackKind } from "@/lib/daw/tracks";
import { useEffect, useState } from "react";
import { InstrumentBrowser } from "./InstrumentBrowser";
import { SoundBrowser } from "./SoundBrowser";

type LibraryTab = "sounds" | "instruments";

const TAB_OPTIONS = [
    { value: "sounds" as const, label: "Sounds" },
    { value: "instruments" as const, label: "Instruments" },
];

/** The tab that suits a track: sounds go on audio tracks, instruments not. */
const getTabFor = (kind: TrackKind): LibraryTab =>
    kind === "instrument" ? "instruments" : "sounds";

/**
 * The library, left of the track headers, in two tabs: Sounds, audio files
 * for audio tracks, and Instruments, synths for instrument tracks. Like
 * Logic's Library it follows the selected track, switching to the tab that
 * suits it whenever a track of the other kind is selected.
 */
export const LibraryPanel = () => {
    const { tracks, selectedTrackId, stopLibraryPreview } = useDaw();

    const selectedTrack =
        tracks.find(
            ({ id, isMaster }) => id === selectedTrackId && !isMaster
        ) ?? null;
    const kind = selectedTrack?.kind ?? null;
    const [tab, setTab] = useState<LibraryTab>(
        kind ? getTabFor(kind) : "sounds"
    );
    const [followedKind, setFollowedKind] = useState(kind);

    // Adjusted while rendering rather than in an effect, so it never shows
    // the wrong tab for a frame.
    if (kind !== followedKind) {
        setFollowedKind(kind);

        if (kind) {
            setTab(getTabFor(kind));
        }
    }

    // A preview has nothing left to stop it once the library closes.
    useEffect(() => stopLibraryPreview, [stopLibraryPreview]);

    return (
        <aside className="flex w-96 shrink-0 flex-col border-r border-black/50 bg-surface shadow-[1px_0_0_oklch(1_0_0/0.04)]">
            {/* As tall as the Tracks header, so their edges line up. */}
            <div className="flex h-11.5 shrink-0 items-center border-b px-2 shadow-[0_1px_0_oklch(0_0_0/0.3)]">
                <SegmentedControl
                    label="Library"
                    value={tab}
                    options={TAB_OPTIONS}
                    onChange={setTab}
                    className="w-full"
                />
            </div>

            {tab === "sounds" ? (
                <SoundBrowser selectedTrack={selectedTrack} />
            ) : (
                <InstrumentBrowser selectedTrack={selectedTrack} />
            )}
        </aside>
    );
};
