"use client";

import { useDaw } from "@/hooks/useDaw";
import { useRef } from "react";
import { BottomPanel } from "./views/BottomPanel";
import { EffectsPanel } from "./views/EffectsPanel";
import { EffectWindows } from "./views/EffectWindows";
import { SidebarPanel } from "./views/SidebarPanel";
import { TopPanel } from "./views/TopPanel";
import { TracksPanel } from "./views/TracksPanel";

export const AppScreen = () => {
    const { isMixerOpen, isEffectsPanelOpen } = useDaw();
    const sidebarScrollRef = useRef<HTMLDivElement>(null);
    const tracksScrollRef = useRef<HTMLDivElement>(null);

    const handleSidebarScroll = () => {
        if (sidebarScrollRef.current && tracksScrollRef.current) {
            tracksScrollRef.current.scrollTop =
                sidebarScrollRef.current.scrollTop;
        }
    };

    const handleTracksScroll = () => {
        if (sidebarScrollRef.current && tracksScrollRef.current) {
            sidebarScrollRef.current.scrollTop =
                tracksScrollRef.current.scrollTop;
        }
    };

    return (
        <div className="h-screen w-screen overflow-hidden bg-background">
            <div className="flex h-full w-full flex-col">
                <TopPanel />

                <div className="flex min-h-32 w-full flex-1 flex-row">
                    <SidebarPanel
                        scrollRef={sidebarScrollRef}
                        onScroll={handleSidebarScroll}
                    />
                    <TracksPanel
                        scrollRef={tracksScrollRef}
                        onScroll={handleTracksScroll}
                    />
                </div>

                {isMixerOpen && <BottomPanel />}
                {isEffectsPanelOpen && <EffectsPanel />}
            </div>

            <EffectWindows />
        </div>
    );
};
