import { getInstrumentDefinition } from "@/lib/daw/instruments/registry";
import type { Track } from "@/lib/daw/tracks";
import { ChevronsUpDown, Piano } from "lucide-react";
import { ComponentProps } from "react";
import { DeviceTitleBar } from "../EffectView/DeviceTitleBar";
import { InstrumentMenu } from "./InstrumentMenu";

interface InstrumentTitleBarProps extends Omit<
    ComponentProps<typeof DeviceTitleBar>,
    "title" | "leading"
> {
    track: Track;
    /** Defaults to the instrument's name. */
    title?: string;
}

/**
 * The instrument's icon, its name, a menu to swap it for another, then
 * whatever `children` adds on the right.
 */
export const InstrumentTitleBar = ({
    track,
    title,
    children,
    ...props
}: InstrumentTitleBarProps) => {
    if (!track.instrument) {
        return null;
    }

    const { name } = getInstrumentDefinition(track.instrument.type);

    return (
        <DeviceTitleBar
            title={title ?? name}
            leading={
                <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
                    <Piano className="size-3.5" />
                </span>
            }
            {...props}
        >
            <InstrumentMenu
                track={track}
                className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-white/7 hover:text-foreground aria-expanded:bg-white/9 aria-expanded:text-foreground"
            >
                <ChevronsUpDown className="size-3.5" />
            </InstrumentMenu>

            {children}
        </DeviceTitleBar>
    );
};
