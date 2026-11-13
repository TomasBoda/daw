import * as Tone from "tone";
import { REGION_FADE_SECONDS } from "../../constants";
import type { Loop } from "../timeline";
import {
    getBlockCount,
    getBlockStart,
    getFirstBlock,
    type AudioSource,
} from "./audioSource";

/** Less than a sample, so a remainder this small is nothing left to queue. */
const TIME_TOLERANCE = 1e-6;
/** Below this fraction of a frame, an offset counts as on the frame. */
const FRAME_TOLERANCE = 1e-6;
/**
 * A block read too late to start on time starts this far from now instead,
 * in step with the rest, missing only what was due meanwhile.
 */
const LATE_START_MARGIN = 0.01;

/** The parts of an audio context a run uses, live or offline. */
export interface StreamContext {
    readonly currentTime: number;
    createGain(): GainNode;
    createBufferSource(): AudioBufferSourceNode;
}

export interface RegionRunOptions {
    source: AudioSource;
    destination: Tone.InputNode;
    /** The audio time `start` plays at. */
    when: number;
    /** Where in the source playing starts, in seconds. */
    start: number;
    /** Where it ends, in seconds, faded out by then. */
    end: number;
    /** How late a block may start, if it's read after it was due. */
    lateStartMargin?: number;
}

/**
 * One uninterrupted pass of a region: its source plays from `start` to `end`,
 * faded in and out exactly as `Tone.Player` did, a block at a time. Each
 * block is read only once its time is near, so memory holds just what is
 * about to play.
 */
export class RegionRun {
    private readonly gain: GainNode;
    /** Where the fade out starts, so it ends with the pass. */
    private readonly fadeOutAt: number;
    /** How loud the fade out starts, below 1 in a pass shorter than two fades. */
    private readonly fadeOutLevel: number;
    /** When the pass ends: the audio time `end` plays at. */
    private readonly endsAt: number;
    private nextBlock: number;
    private readonly blockCount: number;
    /** When playing stops, earlier once cut. */
    private stopsAt: number;
    private readonly playing = new Map<AudioBufferSourceNode, number>();
    private pendingReads = 0;
    private isFinished = false;
    onFinished: (() => void) | null = null;

    constructor(
        private readonly context: StreamContext,
        private readonly options: RegionRunOptions
    ) {
        const { source, destination, when, start, end } = options;
        const fade = REGION_FADE_SECONDS;
        const gain = context.createGain();
        const param = gain.gain;

        this.endsAt = when + end - start;
        this.stopsAt = this.endsAt;
        this.fadeOutAt = this.endsAt - fade;
        this.fadeOutLevel = Math.min(
            Math.max((this.fadeOutAt - when) / fade, 0),
            1
        );
        this.nextBlock = getFirstBlock(source, start);
        this.blockCount = getBlockCount(source);

        // Tone.Player fades in from the start and fades out up to the end,
        // from wherever the fade in got to. A pass shorter than one fade
        // stays silent, as it did there. Silent from the outset too, as a
        // block may start a fraction of a frame before `when`, and a new gain
        // is 1 until its first event.
        param.value = 0;
        param.setValueAtTime(0, when);

        if (this.fadeOutLevel > 0) {
            param.linearRampToValueAtTime(
                this.fadeOutLevel,
                Math.min(when + fade, this.fadeOutAt)
            );
            param.setValueAtTime(this.fadeOutLevel, this.fadeOutAt);
            param.linearRampToValueAtTime(0, this.endsAt);
        }

        Tone.connect(gain, destination);
        this.gain = gain;
    }

    /**
     * Reads and starts every block due before `horizon`. Resolves once they
     * have started, or rejects if one couldn't be read.
     */
    schedule(horizon: number) {
        const reads: Promise<void>[] = [];

        while (this.hasBlockBefore(horizon)) {
            reads.push(this.playBlock(this.nextBlock));
            this.nextBlock++;
        }

        this.checkFinished();

        return Promise.all(reads).then(() => undefined);
    }

    /**
     * Stops playing at `time`, fading out from there as `Tone.Player.stop`
     * did. Blocks that would only start later never do.
     */
    cut(time: number) {
        const cutAt = Math.max(time, this.context.currentTime);

        if (cutAt >= this.stopsAt) {
            return;
        }

        const param = this.gain.gain;
        const level = this.getLevel(cutAt);

        this.stopsAt = Math.min(cutAt + REGION_FADE_SECONDS, this.stopsAt);

        if ("cancelAndHoldAtTime" in param) {
            param.cancelAndHoldAtTime(cutAt);
        } else {
            (param as AudioParam).cancelScheduledValues(cutAt);
        }

        param.setValueAtTime(level, cutAt);
        param.linearRampToValueAtTime(0, this.stopsAt);
        this.playing.forEach((stopAt, node) => {
            const at = Math.min(stopAt, this.stopsAt);

            node.stop(at);
            this.playing.set(node, at);
        });
        this.checkFinished();
    }

    /** Whether a block not yet started is due before `time`. */
    private hasBlockBefore(time: number) {
        const { source, when, start } = this.options;

        if (this.nextBlock >= this.blockCount) {
            return false;
        }

        const blockTime =
            when + Math.max(getBlockStart(source, this.nextBlock) - start, 0);

        return blockTime < Math.min(time, this.stopsAt);
    }

    /** The fade envelope's level at `time`, which a cut fades out from. */
    private getLevel(time: number) {
        const { when } = this.options;
        const fade = REGION_FADE_SECONDS;

        if (time <= when || this.fadeOutLevel === 0) {
            return 0;
        }

        const fadeIn = Math.min((time - when) / fade, this.fadeOutLevel);
        const fadeOut =
            time <= this.fadeOutAt
                ? 1
                : (this.fadeOutLevel * (this.endsAt - time)) / fade;

        return Math.max(Math.min(fadeIn, fadeOut), 0);
    }

    private async playBlock(index: number) {
        this.pendingReads++;

        try {
            this.startBlock(index, await this.options.source.readBlock(index));
        } finally {
            this.pendingReads--;
            this.checkFinished();
        }
    }

    private startBlock(index: number, block: AudioBuffer) {
        const { source, when, start, lateStartMargin = 0 } = this.options;
        const blockStart = getBlockStart(source, index);
        let from = Math.max(start, blockStart);
        let time = when + from - start;
        const stopAt = Math.min(
            when + blockStart + block.duration - start,
            this.stopsAt
        );
        const earliest = this.context.currentTime + lateStartMargin;

        if (time < earliest) {
            from += earliest - time;
            time = earliest;
        }

        // Chrome rounds an offset to a whole frame of the block, but places
        // a start time between frames exactly. So the offset is a whole
        // frame and the start moves by the rest, or a block starting partway
        // in, like a pass's first, would be out of step with the next.
        const offset =
            Math.ceil(
                (from - blockStart) * block.sampleRate - FRAME_TOLERANCE
            ) / block.sampleRate;

        time += offset - (from - blockStart);

        if (time >= stopAt) {
            return;
        }

        const node = this.context.createBufferSource();

        node.buffer = block;
        node.connect(this.gain);
        node.onended = () => {
            node.disconnect();
            this.playing.delete(node);
            this.checkFinished();
        };
        node.start(time, Math.max(offset, 0));
        node.stop(stopAt);
        this.playing.set(node, stopAt);
    }

    private checkFinished() {
        if (
            this.isFinished ||
            this.hasBlockBefore(Infinity) ||
            this.pendingReads > 0 ||
            this.playing.size > 0
        ) {
            return;
        }

        this.isFinished = true;
        this.gain.disconnect();
        this.onFinished?.();
    }
}

/** A region as the streamer plays it. */
export interface StreamVoice {
    startTime: number;
    offset: number;
    duration: number;
    source: AudioSource;
    destination: Tone.InputNode;
    /** Its passes that are playing or queued. */
    runs: Set<RegionRun>;
}

/**
 * Plays regions during live playback. Like the note scheduler, it walks the
 * timeline just ahead of the audio, wrapping at the loop's end, and starts a
 * pass of each region it reaches. Each pass then reads its blocks as they
 * come due.
 */
export class RegionStreamer {
    /** Regions from this point on the timeline haven't been reached yet... */
    private nextPosition = 0;
    /** ...and that point plays at this audio time. */
    private nextTime = 0;
    /** Whether the next span starts mid-song, so regions under it play too. */
    private isFresh = true;
    private readonly runs = new Set<RegionRun>();

    constructor(private readonly getContext: () => StreamContext) {}

    /** Lines up the timeline so that `position` is heard at audio time `time`. */
    arm(position: number, time: number) {
        this.nextPosition = position;
        this.nextTime = time;
        this.isFresh = true;
    }

    /** Starts the passes due before `horizon` and reads their blocks. */
    queue(voices: Iterable<StreamVoice>, loop: Loop | null, horizon: number) {
        const list = [...voices];
        const end = walkTimeline(
            this.nextPosition,
            this.nextTime,
            horizon,
            loop,
            this.isFresh,
            (span) => list.forEach((voice) => this.enter(voice, span))
        );

        this.nextPosition = end.position;
        this.nextTime = end.time;
        this.isFresh = end.isFresh;
        this.runs.forEach((run) => this.schedule(run, horizon));
    }

    /**
     * Plays a region that changed from `position`, at audio time `time`, up
     * to wherever the timeline has been queued.
     */
    requeue(
        voice: StreamVoice,
        position: number,
        time: number,
        loop: Loop | null
    ) {
        walkTimeline(position, time, this.nextTime, loop, true, (span) =>
            this.enter(voice, span)
        );
        voice.runs.forEach((run) => this.schedule(run, this.nextTime));
    }

    /** Stops a region's passes at `time`, fading out. */
    cutVoice(voice: StreamVoice, time: number) {
        voice.runs.forEach((run) => run.cut(time));
    }

    /** Stops everything at `time`, fading out. */
    cutAll(time: number) {
        this.runs.forEach((run) => run.cut(time));
    }

    /** Starts a pass of the region if this span reaches it. */
    private enter(
        voice: StreamVoice,
        { from, to, time, cutoff, isFresh }: Span
    ) {
        const { startTime, offset, duration, source, destination } = voice;
        const regionEnd = startTime + duration;
        const isReached =
            (startTime >= from && startTime < to) ||
            (isFresh && startTime < from && regionEnd > from);

        if (!isReached) {
            return;
        }

        const playFrom = Math.max(startTime, from);
        const playTo = Math.min(regionEnd, cutoff);

        if (playTo <= playFrom) {
            return;
        }

        const run = new RegionRun(this.getContext(), {
            source,
            destination,
            when: time + playFrom - from,
            start: offset + playFrom - startTime,
            end: offset + playTo - startTime,
            lateStartMargin: LATE_START_MARGIN,
        });

        run.onFinished = () => {
            this.runs.delete(run);
            voice.runs.delete(run);
        };
        this.runs.add(run);
        voice.runs.add(run);
    }

    private schedule(run: RegionRun, horizon: number) {
        run.schedule(horizon).catch((error: unknown) =>
            console.warn("Couldn't read audio for playback", error)
        );
    }
}

interface Span {
    /** The part of the timeline, in seconds. */
    from: number;
    to: number;
    /** The audio time `from` plays at. */
    time: number;
    /** Where regions are cut: the loop's end, while one is followed. */
    cutoff: number;
    /** Whether playback starts at `from`, mid-region perhaps. */
    isFresh: boolean;
}

/**
 * Visits the timeline from `position`, heard at `time`, up to audio time
 * `until`, a span at a time, jumping back to the loop's start at its end.
 */
const walkTimeline = (
    position: number,
    time: number,
    until: number,
    loop: Loop | null,
    isFresh: boolean,
    visit: (span: Span) => void
) => {
    // Each pass covers a whole span and then stops, rather than counting up
    // to the horizon: adding a tiny remainder to a large position can round
    // away to nothing, which would never get there.
    while (until - time > TIME_TOLERANCE) {
        const isWrapping =
            loop !== null &&
            position < loop.end &&
            position + until - time >= loop.end;
        const span = isWrapping ? loop.end - position : until - time;

        visit({
            from: position,
            to: position + span,
            time,
            cutoff: loop && position < loop.end ? loop.end : Infinity,
            isFresh,
        });
        time += span;
        position = isWrapping ? loop.start : position + span;
        isFresh = isWrapping;

        if (!isWrapping) {
            break;
        }
    }

    return { position, time, isFresh };
};
