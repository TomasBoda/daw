import { getInstrumentDefinition } from "@/lib/daw/instruments/registry";
import type { Track } from "@/lib/daw/tracks";
import { InstrumentBody } from "../InstrumentView/InstrumentBody";
import { InstrumentTitleBar } from "../InstrumentView/InstrumentTitleBar";
import { FloatingWindow } from "./FloatingWindow";
import { WindowCloseButton } from "./WindowCloseButton";

interface InstrumentWindowProps {
    track: Track;
    stackIndex: number;
}

/** A floating editor for an instrument track's instrument. */
export const InstrumentWindow = ({
    track,
    stackIndex,
}: InstrumentWindowProps) => {
    if (!track.instrument) {
        return null;
    }

    const { name } = getInstrumentDefinition(track.instrument.type);

    return (
        <FloatingWindow
            windowId={track.instrument.id}
            label={`${track.name} ${name}`}
            stackIndex={stackIndex}
            titleBar={
                <InstrumentTitleBar
                    track={track}
                    title={`${track.name} · ${name}`}
                >
                    <WindowCloseButton
                        windowId={track.instrument.id}
                        name={name}
                    />
                </InstrumentTitleBar>
            }
        >
            <InstrumentBody track={track} />
        </FloatingWindow>
    );
};
