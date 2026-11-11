import * as Tone from "tone";
import { QUEUE_AHEAD_SECONDS } from "../constants";
import type { InstrumentProcessor } from "./instruments/instrument";
import { getNoteTime, isNoteInRegion } from "./midi";
import { getSecondsPerBeat, type Loop } from "./timeline";
import type { MidiRegion } from "./tracks";

/** Less than a sample, so a remainder this small is nothing left to queue. */
const TIME_TOLERANCE = 1e-6;

/** An instrument track's notes and the instrument that plays them. */
export interface NoteSource {
    regions: MidiRegion[];
    processor: InstrumentProcessor;
}

/**
 * Hands notes to their instruments just before they are due, like the
 * metronome's clicks, so each starts at its exact time and edits made during
 * playback are heard on the next pass. It keeps counting through loop
 * repeats, cutting notes that cross the loop's end.
 */
export class NoteScheduler {
    /** Notes from this point on the timeline haven't been queued yet... */
    private nextPosition = 0;
    /** ...and that point plays at this audio time. */
    private nextTime = 0;

    /** Lines up the timeline so that `position` is heard at audio time `time`. */
    arm(position: number, time: number) {
        this.nextPosition = position;
        this.nextTime = time;
    }

    /** Queues the notes due soon. `loop` is the loop being followed, if any. */
    queue(sources: NoteSource[], bpm: number, loop: Loop | null) {
        const horizon = Tone.now() + QUEUE_AHEAD_SECONDS;

        // Each pass covers a whole span and then stops, rather than counting
        // up to the horizon: adding a tiny remainder to a large position can
        // round away to nothing, which would never get there.
        while (horizon - this.nextTime > TIME_TOLERANCE) {
            const isWrapping =
                loop !== null &&
                this.nextPosition < loop.end &&
                this.nextPosition + horizon - this.nextTime >= loop.end;
            const span = isWrapping
                ? loop.end - this.nextPosition
                : horizon - this.nextTime;

            this.queueSpan(
                sources,
                bpm,
                this.nextPosition,
                this.nextPosition + span,
                loop
            );
            this.nextTime += span;
            this.nextPosition = isWrapping
                ? loop.start
                : this.nextPosition + span;

            if (!isWrapping) {
                // Whatever rounding left over is covered on the next call.
                return;
            }
        }
    }

    /** Queues the notes starting from `from` up to just before `to`. */
    private queueSpan(
        sources: NoteSource[],
        bpm: number,
        from: number,
        to: number,
        loop: Loop | null
    ) {
        const secondsPerBeat = getSecondsPerBeat(bpm);
        const cutoff = loop && from < loop.end ? loop.end : Infinity;

        for (const { regions, processor } of sources) {
            for (const region of regions) {
                const regionEnd = region.startTime + region.duration;

                if (regionEnd <= from || region.startTime >= to) {
                    continue;
                }

                for (const note of region.notes) {
                    const time = getNoteTime(region, note, bpm);

                    if (
                        time < from ||
                        time >= to ||
                        !isNoteInRegion(region, note, bpm)
                    ) {
                        continue;
                    }

                    const end = Math.min(
                        time + note.duration * secondsPerBeat,
                        regionEnd,
                        cutoff
                    );

                    processor.play(
                        note.pitch,
                        this.nextTime + time - from,
                        end - time,
                        note.velocity
                    );
                }
            }
        }
    }
}
