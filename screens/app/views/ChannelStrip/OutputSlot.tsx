import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Track } from "@/lib/daw/tracks";
import { ChevronsUpDown, Route } from "lucide-react";
import { OutputMenuItems } from "../TrackControls/OutputMenuItems";

interface OutputSlotProps {
    track: Track;
    /** The name of the bus the track plays into. */
    outputName: string;
}

/**
 * Where the strip's sound goes, below its Audio FX as in Logic: click to route
 * the track into a bus or the master. The master plays to the speakers, so its
 * slot only says so.
 */
export const OutputSlot = ({ track, outputName }: OutputSlotProps) => {
    if (track.isMaster) {
        return (
            <div
                title="The master plays to the speakers"
                className="flex h-5 w-full shrink-0 items-center justify-center rounded-sm text-[10px] font-medium text-faint-foreground ring-1 ring-white/7 ring-inset"
            >
                Stereo Out
            </div>
        );
    }

    const label = `Output of ${track.name}: ${outputName}`;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label={label}
                title={label}
                className="flex h-5 w-full shrink-0 cursor-pointer items-center gap-1 rounded-sm bg-white/9 pl-1.5 text-[10px] font-medium text-foreground/90 ring-1 ring-white/9 transition-colors ring-inset hover:bg-white/13 data-popup-open:bg-white/13"
            >
                <Route className="size-2.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-left">
                    {outputName}
                </span>
                <span className="flex h-full w-3.5 shrink-0 items-center justify-center">
                    <ChevronsUpDown className="size-2.5" />
                </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-44">
                <OutputMenuItems track={track} />
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
