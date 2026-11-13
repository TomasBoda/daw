import {
    DropdownMenuItem,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useDaw } from "@/hooks/useDaw";
import { getOutputOptions } from "@/lib/daw/tracks";
import { Plus } from "lucide-react";
import type { TrackControlProps } from "./types";

/**
 * The buses a track can play into, the master first, with its current one
 * checked, then New Bus, which routes it into a bus of its own. It reads the
 * whole song, so it belongs inside a menu, which only renders it while open:
 * a track row or strip itself must not re-render on every change.
 */
export const OutputMenuItems = ({ track }: TrackControlProps) => {
    const { tracks, setTrackOutput, routeToNewBus } = useDaw();

    return (
        <>
            <DropdownMenuRadioGroup
                value={track.outputId}
                onValueChange={(outputId) =>
                    setTrackOutput(track.id, outputId as string)
                }
            >
                {getOutputOptions(track, tracks).map((bus) => (
                    <DropdownMenuRadioItem
                        key={bus.id}
                        value={bus.id}
                        closeOnClick
                    >
                        <span
                            aria-hidden
                            className="size-2.5 shrink-0 rounded-full ring-1 ring-black/30"
                            style={{ backgroundColor: bus.color }}
                        />
                        <span className="truncate">{bus.name}</span>
                    </DropdownMenuRadioItem>
                ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => routeToNewBus(track.id)}>
                <Plus />
                New Bus
            </DropdownMenuItem>
        </>
    );
};
