import { useDaw } from "@/hooks/useDaw";
import {
    DEFAULT_PIXELS_PER_SECOND,
    SIDEBAR_WIDTH,
    TRACK_HEIGHT,
} from "@/lib/constants";
import { clampPixelsPerSecond } from "@/lib/daw/timeline";
import { getWaveformScale } from "@/lib/daw/waveform";
import { cn } from "@/lib/utils";
import {
    RefObject,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { getGridStyle } from "./grid";
import { LoopBar } from "./LoopBar";
import { Playhead } from "./Playhead";
import { PlayheadFollower } from "./PlayheadFollower";
import { RegionClip } from "./RegionClip";
import { RegionGestureContext, type RegionGesture } from "./RegionGesture";
import { ScaleContext } from "./ScaleContext";
import { TimelineRuler } from "./TimelineRuler";
import { useOptionKey } from "./useOptionKey";
import { useRegionMarquee } from "./useRegionMarquee";
import { WaveformScaleContext } from "./WaveformScaleContext";

/** How much one trackpad pinch step zooms. */
const ZOOM_SENSITIVITY = 0.01;

interface TracksPanelProps {
    /** The scroll container shared with the sidebar. */
    scrollRef: RefObject<HTMLDivElement | null>;
}

/** Its loop strip and ruler stick to the top of the shared scroll container. */
export const TracksPanel = ({ scrollRef }: TracksPanelProps) => {
    const {
        tracks,
        timelineSeconds,
        bpm,
        signature,
        loop,
        selectedTrackIds,
        addMidiRegion,
        getRegionPeak,
        songKey,
    } = useDaw();
    const waveformScale = useMemo(
        () => getWaveformScale(tracks, getRegionPeak),
        [tracks, getRegionPeak]
    );
    const [pixelsPerSecond, setPixelsPerSecond] = useState(
        DEFAULT_PIXELS_PER_SECOND
    );
    const [regionGesture, setRegionGesture] = useState<RegionGesture | null>(
        null
    );
    const { marquee, handlers: marqueeHandlers } =
        useRegionMarquee(pixelsPerSecond);
    const isOptionDown = useOptionKey();
    const regionGestureValue = useMemo(
        () => ({ gesture: regionGesture, setGesture: setRegionGesture }),
        [regionGesture]
    );
    // Pinch events arrive faster than renders, so each one builds on this.
    const zoomRef = useRef(DEFAULT_PIXELS_PER_SECOND);
    const timelineSecondsRef = useRef(timelineSeconds);

    // The timeline never ends short of the view: it zooms in just far enough
    // to fill it again whenever it would.
    const fillView = useCallback(() => {
        const scroller = scrollRef.current;

        if (!scroller) {
            return;
        }

        const fitsView = clampPixelsPerSecond(
            (scroller.clientWidth - SIDEBAR_WIDTH) / timelineSecondsRef.current
        );

        if (zoomRef.current < fitsView) {
            zoomRef.current = fitsView;
            setPixelsPerSecond(fitsView);
        }
    }, [scrollRef]);

    // Before paint, as fitting a new song reads it just below. A timeline
    // that got shorter, as when bars shrink with a faster tempo or a smaller
    // signature, or the last region goes, may no longer reach the view's end.
    useLayoutEffect(() => {
        timelineSecondsRef.current = timelineSeconds;
        fillView();
    }, [timelineSeconds, fillView]);

    // Nor may it when the view gets wider, as when the library closes or the
    // window grows.
    useEffect(() => {
        const scroller = scrollRef.current;

        if (!scroller) {
            return;
        }

        const observer = new ResizeObserver(fillView);

        observer.observe(scroller);

        return () => observer.disconnect();
    }, [scrollRef, fillView]);

    // A song that just replaced another (opened, or new) is shown whole:
    // zoomed out until its timeline fills the view, as far as zoom goes.
    // Otherwise a short song opened after a long one would keep the long
    // one's zoom, and leave the view half empty. Only then, so the zoom
    // stays the user's while they work on a song.
    useLayoutEffect(() => {
        const scroller = scrollRef.current;

        if (!scroller) {
            return;
        }

        const fitsView = clampPixelsPerSecond(
            (scroller.clientWidth - SIDEBAR_WIDTH) / timelineSecondsRef.current
        );

        zoomRef.current = fitsView;
        setPixelsPerSecond(fitsView);
    }, [songKey, scrollRef]);
    /** The moment of the song to keep under the pointer once zoomed. */
    const zoomAnchor = useRef<{ seconds: number; offset: number } | null>(null);

    // Trackpad pinches zoom the timeline, keeping the spot under the fingers
    // in place. Chromium and Firefox report a pinch as a wheel event with Ctrl
    // held; Safari has its own gesture events.
    useEffect(() => {
        const scroller = scrollRef.current;

        if (!scroller) {
            return;
        }

        const zoomAt = (clientX: number, factor: number) => {
            const current = zoomRef.current;
            // As in Logic, zooming out stops once the song fills the view.
            const fitsView =
                (scroller.clientWidth - SIDEBAR_WIDTH) /
                timelineSecondsRef.current;
            const next = Math.max(
                clampPixelsPerSecond(current * factor),
                Math.min(fitsView, current)
            );

            if (next === current) {
                return;
            }

            // The sidebar covers the scroller's left edge.
            const offset = Math.max(
                clientX - scroller.getBoundingClientRect().left - SIDEBAR_WIDTH,
                0
            );

            zoomAnchor.current = {
                seconds: (scroller.scrollLeft + offset) / current,
                offset,
            };
            zoomRef.current = next;
            setPixelsPerSecond(next);
        };

        const handleWheel = (event: WheelEvent) => {
            if (!event.ctrlKey) {
                return;
            }

            // Otherwise the browser would zoom the whole page.
            event.preventDefault();
            zoomAt(event.clientX, Math.exp(-event.deltaY * ZOOM_SENSITIVITY));
        };

        let gestureScale = 1;

        const handleGestureStart = (event: Event) => {
            event.preventDefault();
            gestureScale = 1;
        };

        const handleGestureChange = (event: Event) => {
            const { scale, clientX } = event as Event & {
                scale: number;
                clientX: number;
            };

            event.preventDefault();
            zoomAt(clientX, scale / gestureScale);
            gestureScale = scale;
        };

        scroller.addEventListener("wheel", handleWheel, { passive: false });
        scroller.addEventListener("gesturestart", handleGestureStart);
        scroller.addEventListener("gesturechange", handleGestureChange);

        return () => {
            scroller.removeEventListener("wheel", handleWheel);
            scroller.removeEventListener("gesturestart", handleGestureStart);
            scroller.removeEventListener("gesturechange", handleGestureChange);
        };
    }, [scrollRef]);

    // Before paint, so the anchored spot never visibly jumps.
    useLayoutEffect(() => {
        const scroller = scrollRef.current;
        const anchor = zoomAnchor.current;

        if (scroller && anchor) {
            scroller.scrollLeft =
                anchor.seconds * pixelsPerSecond - anchor.offset;
            zoomAnchor.current = null;
        }
    }, [pixelsPerSecond, scrollRef]);

    return (
        <ScaleContext.Provider value={pixelsPerSecond}>
            <RegionGestureContext.Provider value={regionGestureValue}>
                <div
                    // Clipped at its end, so nothing drawn past it, such as
                    // the playhead's cap, adds a strip of empty scrolling.
                    // Clip rather than hidden, which would stop the ruler
                    // from sticking to the scroller.
                    className="flex shrink-0 flex-col overflow-x-clip"
                    // Select All then takes the regions.
                    data-focus-area="timeline"
                    style={{ width: timelineSeconds * pixelsPerSecond }}
                >
                    <LoopBar />
                    <TimelineRuler />

                    <div
                        // Region edges stretch instead of trimming with Option.
                        data-stretch={isOptionDown || undefined}
                        className="group/lanes relative flex-1 touch-none bg-background select-none"
                        style={getGridStyle(bpm, signature, pixelsPerSecond)}
                        {...marqueeHandlers}
                        // As in Logic, double-clicking an empty part of an
                        // instrument lane adds a MIDI region. The selection
                        // rectangle captures the pointer, so the lanes get
                        // the double-click and work out which lane it was.
                        onDoubleClick={(event) => {
                            const { left, top } =
                                event.currentTarget.getBoundingClientRect();
                            const track =
                                tracks[
                                    Math.floor(
                                        (event.clientY - top) / TRACK_HEIGHT
                                    )
                                ];

                            if (track?.kind === "instrument") {
                                addMidiRegion(
                                    track.id,
                                    (event.clientX - left) / pixelsPerSecond
                                );
                            }
                        }}
                    >
                        {loop && (
                            <div
                                aria-hidden
                                className="pointer-events-none absolute inset-y-0 border-x border-loop/25 bg-loop/4"
                                style={{
                                    left: loop.start * pixelsPerSecond,
                                    width:
                                        (loop.end - loop.start) *
                                        pixelsPerSecond,
                                }}
                            />
                        )}
                        <WaveformScaleContext.Provider value={waveformScale}>
                            {tracks.map((track) => (
                                <div
                                    key={track.id}
                                    className={cn(
                                        "relative h-20 border-b border-white/5",
                                        selectedTrackIds.includes(track.id) &&
                                            "bg-white/3"
                                    )}
                                >
                                    {track.regions.map((region) => (
                                        <RegionClip
                                            key={region.id}
                                            track={track}
                                            region={region}
                                        />
                                    ))}
                                </div>
                            ))}
                        </WaveformScaleContext.Provider>

                        {marquee && (
                            <div
                                aria-hidden
                                className="pointer-events-none absolute z-10 marquee"
                                style={marquee}
                            />
                        )}

                        <Playhead />
                    </div>
                </div>

                <PlayheadFollower scrollRef={scrollRef} />
            </RegionGestureContext.Provider>
        </ScaleContext.Provider>
    );
};
