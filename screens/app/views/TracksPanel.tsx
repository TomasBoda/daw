import { usePlayhead, useDaw } from "@/hooks/useDaw";
import {
    findNearestFreeStart,
    trimRegionEnd,
    trimRegionStart,
} from "@/lib/daw/regions";
import {
    getSecondsPerBar,
    getSecondsPerBeat,
    clampPixelsPerSecond,
    DEFAULT_PIXELS_PER_SECOND,
    MIN_LOOP_SECONDS,
    snapToBeat,
    volumeToGain,
    type Loop,
} from "@/lib/daw/timeline";
import {
    isTrackSilenced,
    type Region,
    type RegionRange,
    type Track,
} from "@/lib/daw/tracks";
import { cn } from "@/lib/utils";
import { WAVEFORM_COLUMNS_PER_SECOND } from "@/lib/daw/waveform";
import { SIDEBAR_WIDTH } from "./SidebarPanel";
import {
    ComponentProps,
    createContext,
    CSSProperties,
    PointerEvent,
    ReactNode,
    RefObject,
    useContext,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react";

const FOLLOW_MARGIN = 48;
/** Height of a track lane in pixels, matching its h-20 class. */
const LANE_HEIGHT = 80;
/** How far the pointer must travel before an Alt-drag creates a copy. */
const COPY_DRAG_THRESHOLD = 4;
/** How far the pointer must travel before a press counts as a drag. */
const LOOP_DRAG_THRESHOLD = 4;

/** The timeline's zoom, in pixels per second of audio. */
const ScaleContext = createContext(DEFAULT_PIXELS_PER_SECOND);
const usePixelsPerSecond = () => useContext(ScaleContext);

/** How much one trackpad pinch step zooms. */
const ZOOM_SENSITIVITY = 0.01;
/** Ruler numbers and grid lines thin out below these spacings. */
const MIN_LABEL_SPACING = 32;
const MIN_BAR_LINE_SPACING = 12;
const MIN_BEAT_LINE_SPACING = 6;

const getBarPixels = (bpm: number, pixelsPerSecond: number) =>
    getSecondsPerBar(bpm) * pixelsPerSecond;
const getBeatPixels = (bpm: number, pixelsPerSecond: number) =>
    getSecondsPerBeat(bpm) * pixelsPerSecond;

/** Every how many bars to mark, so marks never get closer than `spacing`. */
const getBarStep = (barPixels: number, spacing: number) => {
    let step = 1;

    while (barPixels * step < spacing) {
        step *= 2;
    }

    return step;
};

/** Bar lines, with fainter beat lines between them while there's room. */
const getGridStyle = (bpm: number, pixelsPerSecond: number) => {
    const barPixels = getBarPixels(bpm, pixelsPerSecond);
    const beatPixels = getBeatPixels(bpm, pixelsPerSecond);
    const barLines = `${barPixels * getBarStep(barPixels, MIN_BAR_LINE_SPACING)}px 100%`;

    if (beatPixels < MIN_BEAT_LINE_SPACING) {
        return {
            backgroundImage:
                "linear-gradient(to right, oklch(1 0 0 / 7%) 1px, transparent 1px)",
            backgroundSize: barLines,
        };
    }

    return {
        backgroundImage:
            "linear-gradient(to right, oklch(1 0 0 / 7%) 1px, transparent 1px), linear-gradient(to right, oklch(1 0 0 / 2.5%) 1px, transparent 1px)",
        backgroundSize: `${barLines}, ${beatPixels}px 100%`,
    };
};

/** Short ticks along the bottom of the ruler, on beats while there's room. */
const getRulerTicksStyle = (bpm: number, pixelsPerSecond: number) => {
    const beatPixels = getBeatPixels(bpm, pixelsPerSecond);
    const barPixels = getBarPixels(bpm, pixelsPerSecond);
    const tickSpacing =
        beatPixels >= MIN_BEAT_LINE_SPACING
            ? beatPixels
            : barPixels * getBarStep(barPixels, MIN_BAR_LINE_SPACING);

    return {
        backgroundImage:
            "linear-gradient(to right, oklch(1 0 0 / 16%) 1px, transparent 1px)",
        backgroundSize: `${tickSpacing}px 5px`,
        backgroundPosition: "0 100%",
        backgroundRepeat: "repeat-x",
    };
};

const useSnap = () => {
    const { bpm } = useDaw();

    return (seconds: number, event: PointerEvent) =>
        event.shiftKey ? seconds : snapToBeat(seconds, bpm);
};

interface PlayheadProps {
    children?: ReactNode;
}

const Playhead = ({ children }: PlayheadProps) => {
    const position = usePlayhead();
    const pixelsPerSecond = usePixelsPerSecond();

    return (
        <div
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-px bg-playhead shadow-[0_0_6px_oklch(1_0_0/0.45),0_0_1px_oklch(0_0_0/0.9)]"
            style={{
                transform: `translateX(${position * pixelsPerSecond}px)`,
            }}
        >
            {children}
        </div>
    );
};

interface PlayheadFollowerProps {
    scrollRef: RefObject<HTMLDivElement | null>;
}

/** Whether the playhead at `x` is in view, short of the right margin. */
const isInView = (scroller: HTMLDivElement, x: number) => {
    // The sidebar covers the left of the shared scroller, so the timeline
    // shows from `scrollLeft` onwards in its own coordinates.
    const visibleEnd =
        scroller.scrollLeft + scroller.clientWidth - SIDEBAR_WIDTH;

    return x >= scroller.scrollLeft && x <= visibleEnd - FOLLOW_MARGIN;
};

/**
 * Scrolls the timeline whenever the playhead leaves the visible area, like
 * Logic's Catch. Scrolling the playhead out of view stops this, so the user
 * can look around during playback. It catches up again once the playhead is
 * back in view, or when the transport changes or the playhead is moved.
 */
const PlayheadFollower = ({ scrollRef }: PlayheadFollowerProps) => {
    const position = usePlayhead();
    const { transportState, getPlayhead } = useDaw();
    const pixelsPerSecond = usePixelsPerSecond();
    // Read, not depended on: zooming isn't a reason to jump to the playhead,
    // and would undo the zoom keeping the spot under the pointer in place.
    const zoomRef = useRef(pixelsPerSecond);
    const isFollowing = useRef(true);
    /** The last scroll position seen, to tell the user's scrolls from ours. */
    const knownScrollLeft = useRef(0);

    useEffect(() => {
        const scroller = scrollRef.current;

        if (!scroller) {
            return;
        }

        const handleScroll = () => {
            // Our own scrolling and vertical scrolls leave this unchanged.
            if (Math.abs(scroller.scrollLeft - knownScrollLeft.current) <= 1) {
                return;
            }

            knownScrollLeft.current = scroller.scrollLeft;
            isFollowing.current = isInView(
                scroller,
                getPlayhead() * zoomRef.current
            );
        };

        scroller.addEventListener("scroll", handleScroll, { passive: true });

        return () => scroller.removeEventListener("scroll", handleScroll);
    }, [scrollRef, getPlayhead]);

    useEffect(() => {
        zoomRef.current = pixelsPerSecond;
    }, [pixelsPerSecond]);

    // Declared first, so it runs before the effect below on the same render.
    useEffect(() => {
        isFollowing.current = true;
    }, [transportState]);

    useEffect(() => {
        const scroller = scrollRef.current;

        if (!scroller) {
            return;
        }

        const x = position * zoomRef.current;

        // Outside playback, the playhead only moves when the user moves it.
        if (transportState !== "playing" || isInView(scroller, x)) {
            isFollowing.current = true;
        }

        if (isFollowing.current && !isInView(scroller, x)) {
            scroller.scrollLeft = Math.max(x - FOLLOW_MARGIN, 0);
            knownScrollLeft.current = scroller.scrollLeft;
        }
    }, [position, transportState, scrollRef]);

    return null;
};

const LoopBar = () => {
    const { timelineSeconds, bpm, loop, setLoop } = useDaw();
    const pixelsPerSecond = usePixelsPerSecond();
    const snap = useSnap();
    const [draft, setDraft] = useState<Loop | null>(null);
    const dragStart = useRef<{
        x: number;
        seconds: number;
        grabbedLoop: Loop | null;
    }>({ x: 0, seconds: 0, grabbedLoop: null });
    const shownLoop = draft ?? loop;

    const clampToTimeline = (seconds: number) =>
        Math.min(Math.max(seconds, 0), timelineSeconds);

    const getPointerSeconds = (event: PointerEvent<HTMLDivElement>) => {
        const { left } = event.currentTarget.getBoundingClientRect();

        return (event.clientX - left) / pixelsPerSecond;
    };

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        const seconds = getPointerSeconds(event);

        event.currentTarget.setPointerCapture(event.pointerId);
        dragStart.current = {
            x: event.clientX,
            seconds,
            grabbedLoop:
                loop && seconds >= loop.start && seconds <= loop.end
                    ? loop
                    : null,
        };
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (
            !event.currentTarget.hasPointerCapture(event.pointerId) ||
            (!draft &&
                Math.abs(event.clientX - dragStart.current.x) <
                    LOOP_DRAG_THRESHOLD)
        ) {
            return;
        }

        const { seconds, grabbedLoop } = dragStart.current;
        const pointerSeconds = getPointerSeconds(event);

        if (grabbedLoop) {
            const length = grabbedLoop.end - grabbedLoop.start;
            const start = Math.min(
                Math.max(
                    snap(grabbedLoop.start + pointerSeconds - seconds, event),
                    0
                ),
                timelineSeconds - length
            );

            setDraft({ start, end: start + length });

            return;
        }

        const from = clampToTimeline(snap(seconds, event));
        const to = clampToTimeline(snap(pointerSeconds, event));

        setDraft({ start: Math.min(from, to), end: Math.max(from, to) });
    };

    const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        const hasChanged =
            draft?.start !== loop?.start || draft?.end !== loop?.end;

        if (!draft) {
            // A press that never became a drag is a click on the loop.
            if (dragStart.current.grabbedLoop) {
                setLoop(null);
            }
        } else if (hasChanged && draft.end - draft.start >= MIN_LOOP_SECONDS) {
            setLoop(draft);
        }

        setDraft(null);
    };

    return (
        <div
            title="Drag to create a loop. Drag a loop to move it, click it to remove it"
            className="sticky top-0 z-20 h-3.5 shrink-0 cursor-pointer touch-none border-b bg-surface select-none"
            style={getGridStyle(bpm, pixelsPerSecond)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => setDraft(null)}
        >
            {shownLoop && (
                <div
                    data-slot="loop"
                    className="absolute inset-y-0.5 cursor-grab rounded-[3px] bg-loop/85 shadow-[inset_0_1px_0_oklch(1_0_0/0.4)] ring-1 ring-black/40 active:cursor-grabbing"
                    style={{
                        left: shownLoop.start * pixelsPerSecond,
                        width:
                            (shownLoop.end - shownLoop.start) * pixelsPerSecond,
                    }}
                />
            )}
        </div>
    );
};

const TimelineRuler = () => {
    const { timelineBars, bpm, seek, resume, pause, transportState } = useDaw();
    const pixelsPerSecond = usePixelsPerSecond();
    const barPixels = getBarPixels(bpm, pixelsPerSecond);
    // Numbers every bar, or every 2, 4… bars when bars get narrow.
    const labelStep = getBarStep(barPixels, MIN_LABEL_SPACING);
    const snap = useSnap();
    const shouldResume = useRef(false);

    const seekToPointer = (event: PointerEvent<HTMLDivElement>) => {
        const { left } = event.currentTarget.getBoundingClientRect();

        seek(snap((event.clientX - left) / pixelsPerSecond, event));
    };

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);

        // Stay silent during the scrub instead of restarting on every move.
        shouldResume.current = transportState === "playing";
        pause();
        seekToPointer(event);
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            seekToPointer(event);
        }
    };

    const handlePointerEnd = () => {
        if (shouldResume.current) {
            shouldResume.current = false;
            resume();
        }
    };

    return (
        <div
            className="sticky top-3.5 z-20 h-8 shrink-0 cursor-pointer touch-none border-b bg-surface shadow-[0_1px_0_oklch(0_0_0/0.3)] select-none"
            style={getRulerTicksStyle(bpm, pixelsPerSecond)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
        >
            {Array.from(
                { length: Math.ceil(timelineBars / labelStep) },
                (_, index) => index * labelStep
            ).map((bar) => (
                <span
                    key={bar}
                    className="absolute inset-y-0 flex items-start border-l border-white/14 pt-1 pl-1.5 font-mono text-[10px] leading-none font-medium text-muted-foreground"
                    style={{ left: bar * barPixels }}
                >
                    {bar + 1}
                </span>
            ))}

            <Playhead>
                <svg
                    aria-hidden
                    viewBox="0 0 11 13"
                    className="absolute top-0.5 left-1/2 h-[13px] w-[11px] -translate-x-1/2 drop-shadow-[0_1px_2px_oklch(0_0_0/0.6)]"
                >
                    <path
                        d="M1.5 0.5h8a1 1 0 0 1 1 1v6.2a1 1 0 0 1-.3.7L6.2 12.1a1 1 0 0 1-1.4 0L.8 8.4a1 1 0 0 1-.3-.7V1.5a1 1 0 0 1 1-1z"
                        className="fill-playhead"
                    />
                </svg>
            </Playhead>
        </div>
    );
};

interface RegionWaveformProps {
    region: Region;
    /** Fader position in dB. */
    volume: number;
}

const RegionWaveform = ({ region, volume }: RegionWaveformProps) => {
    const { getWaveform } = useDaw();
    const waveform = getWaveform(region.audioId);
    const visibleStart = region.audioOffset * WAVEFORM_COLUMNS_PER_SECOND;
    const visibleWidth = region.duration * WAVEFORM_COLUMNS_PER_SECOND;

    if (!waveform) {
        return null;
    }

    return (
        <div className="absolute inset-x-0 top-[18px] bottom-px overflow-hidden">
            <svg
                aria-hidden
                className="size-full fill-(--region) opacity-90"
                viewBox={`${visibleStart} 0 ${visibleWidth} 2`}
                preserveAspectRatio="none"
                style={{ transform: `scaleY(${volumeToGain(volume)})` }}
            >
                <path d={waveform} />
            </svg>
        </div>
    );
};

interface RegionBlockProps extends ComponentProps<"div"> {
    region: Region;
    /** The track whose colour and volume the block is drawn with. */
    track: Track;
    startTime: number;
    laneOffset: number;
}

const RegionBlock = ({
    region,
    track,
    startTime,
    laneOffset,
    className,
    children,
    ...props
}: RegionBlockProps) => {
    const { tracks } = useDaw();
    const pixelsPerSecond = usePixelsPerSecond();

    return (
        <div
            className={cn(
                "absolute inset-y-1 touch-none overflow-hidden rounded-[5px] border border-[color-mix(in_oklch,var(--region)_55%,black)] bg-[color-mix(in_oklch,var(--region)_24%,var(--background))] shadow-[0_1px_2px_oklch(0_0_0/0.4)] select-none",
                isTrackSilenced(track, tracks) && "opacity-45 saturate-[0.35]",
                className
            )}
            style={
                {
                    left: startTime * pixelsPerSecond,
                    width: region.duration * pixelsPerSecond,
                    transform: `translateY(${laneOffset}px)`,
                    "--region": track.color,
                } as CSSProperties
            }
            {...props}
        >
            <div className="flex h-[17px] items-center truncate bg-(--region) px-1.5 text-[11px] leading-none font-semibold text-black/75">
                {region.name}
            </div>
            <RegionWaveform region={region} volume={track.volume} />
            {children}
        </div>
    );
};

/**
 * Drawn inside the region's edges, on a layer above its name bar and
 * waveform, so selecting never makes a region look bigger.
 */
const SELECTED_REGION_OUTLINE =
    "after:pointer-events-none after:absolute after:inset-0 after:rounded-[4px] after:ring-[1.5px] after:ring-white after:ring-inset";

type TrimEdge = "start" | "end";

interface TrimHandleProps {
    edge: TrimEdge;
}

const TrimHandle = ({ edge }: TrimHandleProps) => (
    <div
        data-trim-edge={edge}
        className={cn(
            "absolute inset-y-0 w-[min(8px,25%)] cursor-ew-resize transition-colors hover:bg-white/20",
            edge === "start" ? "left-0" : "right-0"
        )}
    />
);

interface RegionClipProps {
    track: Track;
    region: Region;
}

interface RegionDrag {
    trackId: string;
    startTime: number;
    isCopy: boolean;
}

interface RegionTrim {
    edge: TrimEdge;
    range: RegionRange;
}

const RegionClip = ({ track, region }: RegionClipProps) => {
    const {
        tracks,
        timelineSeconds,
        selectedRegionId,
        moveRegion,
        copyRegion,
        trimRegion,
        selectRegion,
    } = useDaw();
    const snap = useSnap();
    const pixelsPerSecond = usePixelsPerSecond();
    const [drag, setDrag] = useState<RegionDrag | null>(null);
    const [trim, setTrim] = useState<RegionTrim | null>(null);
    const dragOrigin = useRef({ x: 0, y: 0 });
    const shownRegion = trim ? { ...region, ...trim.range } : region;
    const startTime = drag?.startTime ?? shownRegion.startTime;
    const trackIndex = tracks.indexOf(track);
    const dragTrack = tracks.find(({ id }) => id === drag?.trackId) ?? track;
    const laneOffset = (tracks.indexOf(dragTrack) - trackIndex) * LANE_HEIGHT;
    const isCopying = drag?.isCopy === true;
    const hasLeftOrigin =
        drag !== null &&
        (drag.trackId !== track.id || drag.startTime !== region.startTime);

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        // Otherwise the lane underneath would clear the selection.
        event.stopPropagation();

        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        dragOrigin.current = { x: event.clientX, y: event.clientY };
        selectRegion(track.id, region.id);

        const edge = (event.target as HTMLElement).dataset.trimEdge as
            TrimEdge | undefined;

        if (edge && !event.altKey) {
            const { startTime, audioOffset, duration } = region;

            setTrim({ edge, range: { startTime, audioOffset, duration } });

            return;
        }

        setDrag({
            trackId: track.id,
            startTime: region.startTime,
            isCopy: event.altKey,
        });
    };

    const handleTrimMove = (
        event: PointerEvent<HTMLDivElement>,
        edge: TrimEdge
    ) => {
        const deltaSeconds =
            (event.clientX - dragOrigin.current.x) / pixelsPerSecond;
        const others = track.regions.filter(({ id }) => id !== region.id);
        const range =
            edge === "start"
                ? trimRegionStart(
                      region,
                      others,
                      snap(region.startTime + deltaSeconds, event)
                  )
                : trimRegionEnd(
                      region,
                      others,
                      snap(
                          region.startTime + region.duration + deltaSeconds,
                          event
                      )
                  );

        setTrim({ edge, range });
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (trim) {
            handleTrimMove(event, trim.edge);

            return;
        }

        if (!drag) {
            return;
        }

        const deltaX = event.clientX - dragOrigin.current.x;
        const deltaY = event.clientY - dragOrigin.current.y;

        // The original occupies its own spot, so even a tiny movement would
        // place the copy next to it. An Alt-click must not create anything.
        if (
            drag.isCopy &&
            !hasLeftOrigin &&
            Math.hypot(deltaX, deltaY) < COPY_DRAG_THRESHOLD
        ) {
            return;
        }

        const deltaSeconds = deltaX / pixelsPerSecond;
        const deltaLanes = Math.round(deltaY / LANE_HEIGHT);
        // The master is always last and can't hold regions.
        const targetTrack =
            tracks[
                Math.min(
                    Math.max(trackIndex + deltaLanes, 0),
                    tracks.length - 2
                )
            ];
        const nearestStart = findNearestFreeStart(
            drag.isCopy
                ? targetTrack.regions
                : targetTrack.regions.filter(({ id }) => id !== region.id),
            snap(region.startTime + deltaSeconds, event),
            region.duration,
            timelineSeconds
        );

        if (nearestStart !== null) {
            setDrag({
                trackId: targetTrack.id,
                startTime: nearestStart,
                isCopy: drag.isCopy,
            });
        }
    };

    const handlePointerUp = () => {
        if (trim) {
            trimRegion(track.id, region.id, trim.range);
        } else if (drag && hasLeftOrigin) {
            if (drag.isCopy) {
                copyRegion(region, drag.trackId, drag.startTime);
            } else {
                moveRegion(region.id, drag.trackId, drag.startTime);
            }
        }

        setDrag(null);
        setTrim(null);
    };

    const handlePointerCancel = () => {
        setDrag(null);
        setTrim(null);
    };

    const getCursorClass = () => {
        if (trim) {
            return "cursor-ew-resize";
        }

        return isCopying ? "cursor-copy" : "cursor-grab active:cursor-grabbing";
    };

    return (
        <>
            <RegionBlock
                region={shownRegion}
                track={isCopying ? track : dragTrack}
                startTime={isCopying ? region.startTime : startTime}
                laneOffset={isCopying ? 0 : laneOffset}
                className={cn(
                    getCursorClass(),
                    region.id === selectedRegionId &&
                        cn("z-1", SELECTED_REGION_OUTLINE)
                )}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
            >
                <TrimHandle edge="start" />
                <TrimHandle edge="end" />
            </RegionBlock>

            {isCopying && hasLeftOrigin && (
                <RegionBlock
                    region={region}
                    track={dragTrack}
                    startTime={startTime}
                    laneOffset={laneOffset}
                    className={cn(
                        "pointer-events-none z-1 opacity-80",
                        SELECTED_REGION_OUTLINE
                    )}
                />
            )}
        </>
    );
};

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
        loop,
        selectedTrackId,
        selectRegion,
    } = useDaw();
    const [pixelsPerSecond, setPixelsPerSecond] = useState(
        DEFAULT_PIXELS_PER_SECOND
    );
    // Pinch events arrive faster than renders, so each one builds on this.
    const zoomRef = useRef(DEFAULT_PIXELS_PER_SECOND);
    const timelineSecondsRef = useRef(timelineSeconds);

    useEffect(() => {
        timelineSecondsRef.current = timelineSeconds;
    }, [timelineSeconds]);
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
            <div
                className="flex shrink-0 flex-col"
                style={{ width: timelineSeconds * pixelsPerSecond }}
            >
                <LoopBar />
                <TimelineRuler />

                <div
                    className="relative flex-1 bg-background"
                    style={getGridStyle(bpm, pixelsPerSecond)}
                >
                    {loop && (
                        <div
                            aria-hidden
                            className="pointer-events-none absolute inset-y-0 border-x border-loop/20 bg-loop/[0.035]"
                            style={{
                                left: loop.start * pixelsPerSecond,
                                width:
                                    (loop.end - loop.start) * pixelsPerSecond,
                            }}
                        />
                    )}
                    {tracks.map((track) => (
                        <div
                            key={track.id}
                            className={cn(
                                "relative h-20 border-b border-white/5",
                                track.id === selectedTrackId &&
                                    "bg-white/[0.025]"
                            )}
                            onPointerDown={() => selectRegion(track.id, null)}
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

                    <Playhead />
                </div>
            </div>

            <PlayheadFollower scrollRef={scrollRef} />
        </ScaleContext.Provider>
    );
};
