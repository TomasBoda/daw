import {
    getCategoryInstruments,
    INSTRUMENT_CATEGORIES,
} from "@/lib/daw/instruments/registry";
import type { Track } from "@/lib/daw/tracks";
import { useState } from "react";
import { LibraryBrowser } from "./LibraryBrowser";
import { LibraryInstrumentRow } from "./LibraryInstrumentRow";
import { LibraryTarget } from "./LibraryTarget";

interface InstrumentBrowserProps {
    /** The main selected track, if it isn't the master. */
    selectedTrack: Track | null;
}

/**
 * The library's Instruments tab: synths to preview, then load onto the
 * selected instrument track, or onto a new one when an audio track is selected.
 */
export const InstrumentBrowser = ({
    selectedTrack,
}: InstrumentBrowserProps) => {
    const [categoryId, setCategoryId] = useState(INSTRUMENT_CATEGORIES[0].id);

    const targetTrack =
        selectedTrack?.kind === "instrument" ? selectedTrack : null;

    return (
        <LibraryBrowser
            categories={INSTRUMENT_CATEGORIES.map((category) => ({
                ...category,
                count: getCategoryInstruments(category.id).length,
            }))}
            selectedId={categoryId}
            onSelect={setCategoryId}
            emptyText="No instruments here yet."
            footer={
                targetTrack ? (
                    <LibraryTarget action="Loads onto" track={targetTrack} />
                ) : (
                    <span>Adds a new instrument track</span>
                )
            }
        >
            {getCategoryInstruments(categoryId).map((definition) => (
                <LibraryInstrumentRow
                    key={definition.type}
                    definition={definition}
                    targetTrack={targetTrack}
                />
            ))}
        </LibraryBrowser>
    );
};
