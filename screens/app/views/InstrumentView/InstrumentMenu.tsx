import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDaw } from "@/hooks/useDaw";
import type { Track } from "@/lib/daw/tracks";
import { ReactNode } from "react";
import { InstrumentRadioItems } from "./InstrumentRadioItems";

interface InstrumentMenuProps {
    track: Track;
    className: string;
    children: ReactNode;
}

/** Lists every instrument, to swap the track's for another. */
export const InstrumentMenu = ({
    track,
    className,
    children,
}: InstrumentMenuProps) => {
    const { setTrackInstrument } = useDaw();
    const label = `Change ${track.name}'s instrument`;

    if (!track.instrument) {
        return null;
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label={label}
                title={label}
                className={className}
                // Keeps a draggable title bar from starting a drag.
                onPointerDown={(event) => event.stopPropagation()}
            >
                {children}
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-44">
                <InstrumentRadioItems
                    value={track.instrument.type}
                    onChange={(type) => setTrackInstrument(track.id, type)}
                />
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
