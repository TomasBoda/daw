import type { Region, RegionRange } from "./tracks";

/** Lets regions sit flush against each other despite rounding errors. */
const EPSILON = 1e-6;
/** Fades each region's edges, so a cut mid-waveform doesn't click. */
export const REGION_FADE_SECONDS = 0.005;
/** Keeps a trimmed region wide enough to grab. */
const MIN_REGION_DURATION = 0.25;

/**
 * Cuts a region in two at `time`, each half keeping its audio where it was.
 * Returns null when a half would be shorter than a trim allows.
 */
export const splitRegion = (
    region: Region,
    time: number,
    rightId: string
): [Region, Region] | null => {
    const leftDuration = time - region.startTime;
    const rightDuration = region.duration - leftDuration;

    if (
        leftDuration < MIN_REGION_DURATION - EPSILON ||
        rightDuration < MIN_REGION_DURATION - EPSILON
    ) {
        return null;
    }

    return [
        { ...region, duration: leftDuration },
        {
            ...region,
            id: rightId,
            startTime: time,
            audioOffset: region.audioOffset + leftDuration,
            duration: rightDuration,
        },
    ];
};

/**
 * Moves a region's start edge, keeping its audio in place. It stops at the
 * audio's true start, the previous region, the timeline start, and just before
 * the region's end.
 */
export const trimRegionStart = (
    region: Region,
    others: Region[],
    desiredStart: number
): RegionRange => {
    const end = region.startTime + region.duration;
    const earliestStart = Math.max(
        0,
        region.startTime - region.audioOffset,
        ...others
            .map((other) => other.startTime + other.duration)
            .filter((otherEnd) => otherEnd <= region.startTime + EPSILON)
    );
    const startTime = Math.min(
        Math.max(desiredStart, earliestStart),
        end - MIN_REGION_DURATION
    );

    return {
        startTime,
        audioOffset: Math.max(
            region.audioOffset + startTime - region.startTime,
            0
        ),
        duration: end - startTime,
    };
};

/**
 * Moves a region's end edge. It stops at the audio's true end, the next
 * region, and just after the region's start.
 */
export const trimRegionEnd = (
    region: Region,
    others: Region[],
    desiredEnd: number
): RegionRange => {
    const { startTime, audioOffset } = region;
    const latestEnd = Math.min(
        startTime - audioOffset + region.audioDuration,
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

    return { startTime, audioOffset, duration: end - startTime };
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
