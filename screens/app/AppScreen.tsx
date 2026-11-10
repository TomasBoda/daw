"use client";

import { useDaw } from "@/hooks/useDaw";
import { useRef } from "react";
import { BottomPanel } from "./views/BottomPanel";
import { EffectsPanel } from "./views/EffectsPanel";
import { EffectWindows } from "./views/EffectWindows";
import { RemoveTrackDialog } from "./views/RemoveTrackDialog";
import { SidebarPanel } from "./views/SidebarPanel";
import { TopPanel } from "./views/TopPanel";
import { TracksPanel } from "./views/TracksPanel";

export const AppScreen = () => {
    const { isMixerOpen, isEffectsPanelOpen } = useDaw();
    const tracksScrollRef = useRef<HTMLDivElement>(null);

    return (
        <div className="h-screen w-screen overflow-hidden bg-background">
            <div className="flex h-full w-full flex-col">
                <TopPanel />

                {/*
                 * One scroll container for the track headers and the timeline,
                 * so they can't drift apart while scrolling. The headers stick
                 * to its left edge and the ruler to its top.
                 */}
                <div
                    ref={tracksScrollRef}
                    className="min-h-32 w-full flex-1 overflow-auto"
                >
                    <div className="flex min-h-full w-max min-w-full">
                        <SidebarPanel scrollRef={tracksScrollRef} />
                        <TracksPanel scrollRef={tracksScrollRef} />
                    </div>
                </div>

                {isMixerOpen && <BottomPanel />}
                {isEffectsPanelOpen && <EffectsPanel />}
            </div>

            <EffectWindows />
            <RemoveTrackDialog />
        </div>
    );
};
