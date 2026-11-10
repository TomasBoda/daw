import { BounceDialog } from "../BounceDialog/BounceDialog";
import { ControlMenu } from "./ControlMenu";
import { GeneralMenu } from "./GeneralMenu/GeneralMenu";
import { MetronomeMenu } from "./MetronomeMenu";
import { PanelMenu } from "./PanelMenu";
import { PositionDisplay } from "./PositionDisplay/PositionDisplay";
import { ProjectTitle } from "./ProjectTitle";
import { StatusArea } from "./StatusArea";

/** The control bar: project and view controls, transport and display. */
export const TopPanel = () => {
    return (
        <header className="grid h-16 w-full shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b bg-surface px-3 shadow-[0_1px_0_oklch(0_0_0/0.35)]">
            <div className="flex min-w-0 items-center gap-2">
                <GeneralMenu />
                <PanelMenu />
                <ProjectTitle />
            </div>

            <div className="flex items-center gap-3">
                <ControlMenu />
                <PositionDisplay />
                <MetronomeMenu />
            </div>

            <div className="flex min-w-0 justify-end">
                <StatusArea />
            </div>

            <BounceDialog />
        </header>
    );
};
