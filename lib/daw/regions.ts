import {
    MAX_STRETCH,
    MIN_REGION_DURATION,
    MIN_SPLIT_DURATION,
    MIN_STRETCH,
} from "../constants";
import type {
    AudioRegion,
    MidiRegion,
    Region,
    RegionRange,
    StretchRange,
} from "./tracks";

/** Lets regions sit flush against each other despite rounding errors. */
const EPSILON = 1e-6;

/**
 * Splits a MIDI region's notes where its content reaches `beat`: the notes
 * starting before go left, the rest right. Neither half keeps hidden copies.
 */
const splitNotes = (region: MidiRegion, beat: number) => [
    region.notes.filter(({ start }) => start < beat - EPSILON),
    region.notes.filter(({ start }) => start >= beat - EPSILON),
];

/**
 * Cuts a region in two at `time`, each half keeping its content where it was.
 * A MIDI region's notes go to the half they start in. `beatsPerSecond` turns
 * the cut into a beat of a MIDI region's content. Returns null when a half
 * would be too short to fade in and out.
 */
export const splitRegion = (
    region: Region,
    time: number,
    rightId: string,
    beatsPerSecond: number
): [Region, Region] | null => {
    const leftDuration = time - region.startTime;
    const rightDuration = region.duration - leftDuration;

    if (
        leftDuration < MIN_SPLIT_DURATION - EPSILON ||
        rightDuration < MIN_SPLIT_DURATION - EPSILON
    ) {
        return null;
    }

    const right = {
        id: rightId,
        startTime: time,
        offset: region.offset + leftDuration,
        duration: rightDuration,
    };

    if (region.kind === "audio") {
        return [
            { ...region, duration: leftDuration },
            { ...region, ...right },
        ];
    }

    const [leftNotes, rightNotes] = splitNotes(
        region,
        (time - region.startTime + region.offset) * beatsPerSecond
    );

    return [
        { ...region, duration: leftDuration, notes: leftNotes },
        { ...region, ...right, notes: rightNotes },
    ];
};

/**
 * Moves a region's start edge, keeping its content in place. It stops at an
 * audio region's true start, the previous region, the timeline start, and
 * just before the region's end. A MIDI region can grow past where it began.
 */
export const trimRegionStart = (
    region: Region,
    others: Region[],
    desiredStart: number
): RegionRange => {
    const end = region.startTime + region.duration;
    const earliestStart = Math.max(
        0,
        region.kind === "audio" ? region.startTime - region.offset : 0,
        ...others
            .map((other) => other.startTime + other.duration)
            .filter((otherEnd) => otherEnd <= region.startTime + EPSILON)
    );
    const startTime = Math.min(
        Math.max(desiredStart, earliestStart),
        end - MIN_REGION_DURATION
    );

    const offset = region.offset + startTime - region.startTime;

    return {
        startTime,
        offset: region.kind === "audio" ? Math.max(offset, 0) : offset,
        duration: end - startTime,
    };
};

/**
 * Moves a region's end edge. It stops at an audio region's true end, the next
 * region, and just after the region's start.
 */
export const trimRegionEnd = (
    region: Region,
    others: Region[],
    desiredEnd: number
): RegionRange => {
    const { startTime, offset } = region;
    const latestEnd = Math.min(
        region.kind === "audio"
            ? startTime - offset + region.audioDuration
            : Infinity,
        ...others
            .map((other) => other.startTime)
            .filter(
                (otherStart) =>
                    otherStart >= startTime + region.duration - EPSILON
            )
    );
    const end = Math.max(
        Math.min(desiredEnd, latestEnd),
        startTime + MIN_REGION_DURATION
    );

    return { startTime, offset, duration: end - startTime };
};

/**
 * Moves one edge of a region and squashes or prolongs its audio to fill the
 * new length, keeping the other edge in place. The stretch is always worked
 * out from the original audio, so stretching again never compounds. It stops
 * at the stretch limits, the minimum length and the neighbouring regions.
 */
export const stretchRegionEdge = (
    region: AudioRegion,
    others: Region[],
    edge: "start" | "end",
    desiredEdge: number
): StretchRange => {
    const start = region.startTime;
    const end = region.startTime + region.duration;
    // The part of the original audio the region plays, in original seconds.
    const sourceDuration = region.duration / region.stretch;
    const room =
        edge === "start"
            ? end -
              Math.max(
                  0,
                  ...others
                      .map((other) => other.startTime + other.duration)
                      .filter((otherEnd) => otherEnd <= start + EPSILON)
              )
            : Math.min(
                  Infinity,
                  ...others
                      .map((other) => other.startTime)
                      .filter((otherStart) => otherStart >= end - EPSILON)
              ) - start;
    const desiredDuration =
        edge === "start" ? end - desiredEdge : desiredEdge - start;
    const duration = Math.min(
        Math.min(
            Math.max(
                desiredDuration,
                MIN_REGION_DURATION,
                sourceDuration * MIN_STRETCH
            ),
            sourceDuration * MAX_STRETCH
        ),
        room
    );
    const stretch = duration / sourceDuration;
    const scale = stretch / region.stretch;

    return {
        startTime: edge === "start" ? end - duration : start,
        offset: region.offset * scale,
        duration,
        audioDuration: region.audioDuration * scale,
        stretch,
    };
};

export const isRangeFree = (
    regions: Region[],
    startTime: number,
    duration: number
) =>
    regions.every(
        (region) =>
            startTime + duration <= region.startTime + EPSILON ||
            startTime >= region.startTime + region.duration - EPSILON
    );

/** The first start at or after `earliest` where the range fits. */
export const findFreeStart = (
    regions: Region[],
    earliest: number,
    duration: number
) => {
    let start = earliest;

    for (const region of [...regions].sort(
        (a, b) => a.startTime - b.startTime
    )) {
        if (!isRangeFree([region], start, duration)) {
            start = region.startTime + region.duration;
        }
    }

    return start;
};

/**
 * The free start closest to `desired`, inside the timeline. A dragged region
 * stops against its neighbour, then jumps across once the other side is closer.
 * Returns null when there is no room anywhere.
 */
export const findNearestFreeStart = (
    others: Region[],
    desired: number,
    duration: number,
    timelineSeconds: number
) => {
    const target = Math.min(Math.max(desired, 0), timelineSeconds - duration);
    const [nearest = null] = [
        target,
        ...others.flatMap((other) => [
            other.startTime + other.duration,
            other.startTime - duration,
        ]),
    ]
        .filter(
            (start) =>
                start >= 0 &&
                start + duration <= timelineSeconds + EPSILON &&
                isRangeFree(others, start, duration)
        )
        .sort((a, b) => Math.abs(a - target) - Math.abs(b - target));

    return nearest;
};
