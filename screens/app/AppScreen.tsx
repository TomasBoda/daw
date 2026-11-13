"use client";

import { useDaw } from "@/hooks/useDaw";
import { useRef } from "react";
import { ClearCacheDialog } from "./views/ClearCacheDialog";
import { EffectsPanel } from "./views/EffectsPanel/EffectsPanel";
import { EffectWindows } from "./views/EffectWindows/EffectWindows";
import { LibraryPanel } from "./views/LibraryPanel/LibraryPanel";
import { MixerPanel } from "./views/MixerPanel";
import { NewProjectDialog } from "./views/NewProjectDialog";
import { PianoRollPanel } from "./views/PianoRollPanel/PianoRollPanel";
import { RemoveTrackDialog } from "./views/RemoveTrackDialog";
import { OpeningDialog } from "./views/OpeningDialog";
import { SaveAsDialog } from "./views/SaveAsDialog";
import { SavingDialog } from "./views/SavingDialog";
import { SidebarPanel } from "./views/SidebarPanel/SidebarPanel";
import { StartDialog } from "./views/StartDialog";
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

                {/* The library runs the full height, beside the bottom panel too. */}
                <div className="flex min-h-0 w-full flex-1">
                    {daw.isLibraryOpen && <LibraryPanel />}

                    <div className="flex min-w-0 flex-1 flex-col">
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
                        {daw.isPianoRollOpen && <PianoRollPanel />}
                    </div>
                </div>
            </div>

            <EffectWindows />
            <RemoveTrackDialog />
            <UnsavedChangesDialog />
            <SaveAsDialog />
            <SavingDialog />
            <OpeningDialog />
            <StartDialog />
            <ClearCacheDialog />
            <NewProjectDialog />
        </div>
    );
};
