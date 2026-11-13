import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuShortcut,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDawActions } from "@/hooks/useDaw";
import { TRACK_COLORS } from "@/lib/constants";
import {
    CopyPlus,
    Ellipsis,
    LoaderCircle,
    Palette,
    Piano,
    Trash2,
    Upload,
} from "lucide-react";
import { ChangeEvent, useRef } from "react";
import { InstrumentRadioItems } from "../InstrumentView/InstrumentRadioItems";
import type { TrackControlProps } from "./types";

/** Opens on hover beside the menu, like Track Color, to swap the instrument. */
const TrackInstrumentMenu = ({ track }: TrackControlProps) => {
    const { setTrackInstrument } = useDawActions();

    if (!track.instrument) {
        return null;
    }

    return (
        <DropdownMenuSub>
            <DropdownMenuSubTrigger>
                <Piano />
                Instrument
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-44">
                <InstrumentRadioItems
                    value={track.instrument.type}
                    onChange={(type) => setTrackInstrument(track.id, type)}
                />
            </DropdownMenuSubContent>
        </DropdownMenuSub>
    );
};

/**
 * Opens on hover beside the menu, listing the palette new tracks take their
 * colours from. A colour from elsewhere, as an opened project can have, leaves
 * nothing checked.
 */
const TrackColorMenu = ({ track }: TrackControlProps) => {
    const { setTrackColor } = useDawActions();

    return (
        <DropdownMenuSub>
            <DropdownMenuSubTrigger>
                <Palette />
                Track Color
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-36">
                <DropdownMenuRadioGroup
                    value={track.color}
                    onValueChange={(color) =>
                        setTrackColor(track.id, color as string)
                    }
                >
                    {TRACK_COLORS.map(({ name, value }) => (
                        <DropdownMenuRadioItem
                            key={value}
                            value={value}
                            closeOnClick
                        >
                            <span
                                aria-hidden
                                className="size-3 shrink-0 rounded-full shadow-[inset_0_1px_0_oklch(1_0_0/0.35)] ring-1 ring-black/40"
                                style={{ backgroundColor: value }}
                            />
                            {name}
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
        </DropdownMenuSub>
    );
};

/**
 * The track's ⋯ menu: importing audio (or the instrument, on an instrument
 * track), duplicating, colour and deleting.
 */
export const TrackMenu = ({ track }: TrackControlProps) => {
    const { importAudio, duplicateTrack, requestTrackRemoval } =
        useDawActions();
    // Outside the menu, so it still exists after the menu closes.
    const inputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];

        // Without this, picking the same file again would not fire a change.
        event.target.value = "";

        if (file) {
            importAudio(track.id, file);
        }
    };

    if (track.isMaster) {
        return null;
    }

    return (
        <>
            <input
                ref={inputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handleFileChange}
            />
            <DropdownMenu>
                <DropdownMenuTrigger
                    render={
                        <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`${track.name} options`}
                            title="Track options"
                        />
                    }
                >
                    {track.isImporting ? (
                        <LoaderCircle className="animate-spin" />
                    ) : (
                        <Ellipsis />
                    )}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                    {track.kind === "audio" ? (
                        <DropdownMenuItem
                            disabled={track.isImporting}
                            onClick={() => inputRef.current?.click()}
                        >
                            <Upload />
                            Import Audio File…
                        </DropdownMenuItem>
                    ) : (
                        <TrackInstrumentMenu track={track} />
                    )}
                    <DropdownMenuItem onClick={() => duplicateTrack(track.id)}>
                        <CopyPlus />
                        Duplicate Track
                    </DropdownMenuItem>
                    <TrackColorMenu track={track} />
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onClick={() => requestTrackRemoval(track.id)}
                    >
                        <Trash2 />
                        Delete Track
                        <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </>
    );
};
