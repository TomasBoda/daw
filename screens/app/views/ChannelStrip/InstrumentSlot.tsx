import { useDawActions } from "@/hooks/useDaw";
import { getInstrumentDefinition } from "@/lib/daw/instruments/registry";
import type { Track } from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { ChevronsUpDown, Piano } from "lucide-react";
import { InstrumentMenu } from "../InstrumentView/InstrumentMenu";

interface InstrumentSlotProps {
    track: Track;
}

/**
 * The strip's instrument, above its Audio FX as in Logic: click to open its
 * window, or use the chevron to swap it. Audio tracks keep the space empty, so
 * every strip's controls line up.
 */
export const InstrumentSlot = ({ track }: InstrumentSlotProps) => {
    const { openEffectWindow } = useDawActions();
    const { instrument } = track;
    const name = instrument
        ? getInstrumentDefinition(instrument.type).name
        : "";

    return (
        <div
            aria-hidden={!instrument}
            className={cn(
                "flex h-5 w-full shrink-0 items-center rounded-sm bg-white/9 text-[10px] font-medium text-foreground/90 ring-1 ring-white/9 transition-colors ring-inset hover:bg-white/13",
                !instrument && "invisible"
            )}
        >
            <button
                type="button"
                title={`Open ${name}`}
                disabled={!instrument}
                className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1 pl-1.5 text-left"
                onClick={() => instrument && openEffectWindow(instrument.id)}
            >
                <Piano className="size-2.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{name}</span>
            </button>

            <InstrumentMenu
                track={track}
                className="flex h-full w-3.5 shrink-0 items-center justify-center"
            >
                <ChevronsUpDown className="size-2.5" />
            </InstrumentMenu>
        </div>
    );
};
