import { Merge } from "lucide-react";
import { BounceDialog } from "../BounceDialog/BounceDialog";
import { ControlMenu } from "./ControlMenu";
import { GeneralMenu } from "./GeneralMenu/GeneralMenu";
import { MetronomeMenu } from "./MetronomeMenu";
import { PanelMenu } from "./PanelMenu";
import { PositionDisplay } from "./PositionDisplay/PositionDisplay";
import { ProjectTitle } from "./ProjectTitle";
import { StatusArea } from "./StatusArea";
import { cn } from "cn";
import { TRACK_COLORS } from "@/lib/constants";

/**
 * The control bar. The display sits in the exact centre, in a column of its
 * own between two equal ones. The transport is against its left and the
 * metronome against its right, so playback is one cluster. The project (menus
 * and name) is at the left end, and what the window shows (status and the
 * panel buttons) at the right end.
 */
export const TopPanel = () => {
    return (
        <header className="grid h-14 w-full shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b bg-surface px-3">
            <div className="flex min-w-0 items-center gap-2">
                <div className="flex size-8 flex-col items-center justify-center gap-2 rounded-lg bg-black">
                    <Merge className="size-3 text-white" />
                </div>

                <GeneralMenu />
                <ProjectTitle />

                <div className="ml-auto pl-2">
                    <ControlMenu />
                </div>
            </div>

            <PositionDisplay />

            <div className="flex min-w-0 items-center gap-2">
                <MetronomeMenu />

                <div className="ml-auto flex min-w-0 items-center gap-2 pl-2">
                    <StatusArea />
                    <PanelMenu />
                </div>
            </div>

            <BounceDialog />
        </header>
    );
};
