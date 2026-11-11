import * as Tone from "tone";
import type { EffectValues } from "../effects/effect";
import type { InstrumentProcessor, PreviewNote } from "./instrument";

/** The key that plays a pitched drum, such as a tom, at its Tune knob. */
export const DRUM_TUNE_KEY = 60;

/** The parts of a Tone synth a drum needs to cancel what it has queued. */
interface Silenceable {
    envelope: Tone.Envelope;
    triggerRelease(time: number): unknown;
}

interface DrumOptions<K extends string> {
    /** The node that leaves the drum. */
    output: Tone.ToneAudioNode;
    /** Every node it owns, to dispose of. */
    nodes: Tone.ToneAudioNode[];
    /** The synths it strikes, so Stop can cancel their queued hits. */
    synths: Silenceable[];
    /** Strikes the drum at an exact time, for the key pressed. */
    strike: (pitch: number, time: number, velocity: number) => void;
    update: (values: EffectValues<K>) => void;
}

/**
 * Builds a one-shot drum: every note strikes it at its exact time and its
 * length doesn't matter, as with a drum machine. A new hit cuts the last one
 * short, which suits drums and keeps them light.
 */
export const createDrumProcessor = <K extends string>({
    output,
    nodes,
    synths,
    strike,
    update,
}: DrumOptions<K>): InstrumentProcessor<K> => ({
    output,
    play: (pitch, time, _duration, velocity) => strike(pitch, time, velocity),
    noteOn: strike,
    noteOff: () => {},
    silence: (time) =>
        synths.forEach((synth) => {
            synth.envelope.cancel(time);
            synth.triggerRelease(time);
        }),
    update,
    dispose: () => nodes.forEach((node) => node.dispose()),
});

/** The frequency a pitched drum plays a key at: its tune at middle C. */
export const getDrumFrequency = (tune: number, pitch: number) =>
    tune * 2 ** ((pitch - DRUM_TUNE_KEY) / 12);

/** How long a preview step lasts: a sixteenth note at 100 BPM. */
const PREVIEW_STEP = 0.15;

/**
 * A drum's library preview: hits on these sixteenth-note steps of two bars,
 * on middle C unless a step says otherwise.
 */
export const createDrumPreview = (
    steps: (number | { step: number; note?: number; velocity?: number })[]
): PreviewNote[] =>
    steps.map((step) => {
        const {
            step: index,
            note = DRUM_TUNE_KEY,
            velocity = 0.9,
        } = typeof step === "number" ? { step } : step;

        return {
            note,
            time: index * PREVIEW_STEP,
            duration: PREVIEW_STEP,
            velocity,
        };
    });
