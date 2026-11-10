"use client";

import { useDaw } from "@/hooks/useDaw";
import { useRef } from "react";
import { EffectsPanel } from "./views/EffectsPanel/EffectsPanel";
import { EffectWindows } from "./views/EffectWindows/EffectWindows";
import { MixerPanel } from "./views/MixerPanel";
import { RemoveTrackDialog } from "./views/RemoveTrackDialog";
import { ReopenProjectDialog } from "./views/ReopenProjectDialog";
import { SavingDialog } from "./views/SavingDialog";
import { SidebarPanel } from "./views/SidebarPanel/SidebarPanel";
import { TopPanel } from "./views/TopPanel/TopPanel";
import { TracksPanel } from "./views/TracksPanel/TracksPanel";
import { UnsavedChangesDialog } from "./views/UnsavedChangesDialog";

export const AppScreen = () => {
    const daw = useDaw();

    const tracksScrollRef = useRef<HTMLDivElement>(null);

    return (
        <div className="h-screen w-screen overflow-hidden bg-background">
            <div className="flex h-full w-full flex-col">
                <TopPanel />

                <div
                    ref={tracksScrollRef}
                    className="min-h-32 w-full flex-1 overflow-auto"
                >
                    <div className="flex min-h-full w-max min-w-full">
                        <SidebarPanel scrollRef={tracksScrollRef} />
                        <TracksPanel scrollRef={tracksScrollRef} />
                    </div>
                </div>

                {daw.isMixerOpen && <MixerPanel />}
                {daw.isEffectsPanelOpen && <EffectsPanel />}
            </div>

            <EffectWindows />
            <RemoveTrackDialog />
            <UnsavedChangesDialog />
            <SavingDialog />
            <ReopenProjectDialog />
        </div>
    );
};
