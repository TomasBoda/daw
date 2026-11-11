import * as Tone from "tone";
import type { EffectParamSpec, EffectValues } from "../effects/effect";
import { formatHertz, formatSeconds } from "../format";
import type { VoicePool } from "./VoicePool";

/** A note an instrument plays as its library preview, timed in seconds. */
export interface PreviewNote {
    /** The MIDI note number: 60 is middle C. */
    note: number;
    time: number;
    duration: number;
    velocity?: number;
}

/**
 * The audio side of a running instrument, created once per instrument track.
 * Notes are MIDI note numbers, times are audio context times in seconds and
 * velocities run from 0 to 1.
 */
export interface InstrumentProcessor<K extends string = string> {
    output: Tone.ToneAudioNode;
    /** Plays a whole note, scheduled at its exact time. */
    play: (
        pitch: number,
        time: number,
        duration: number,
        velocity: number
    ) => void;
    /** Starts a note that sounds until `noteOff`, as a key held down. */
    noteOn: (pitch: number, time: number, velocity: number) => void;
    noteOff: (pitch: number, time: number) => void;
    /**
     * Cancels every note due after `time` and lets the ones sounding go into
     * their release, as a Stop does.
     */
    silence: (time: number) => void;
    /** Called with all values whenever the user changes one. */
    update: (values: EffectValues<K>) => void;
    dispose: () => void;
    /** For an instrument that loads asynchronously, resolves once it can play. */
    ready?: Promise<unknown>;
}

/**
 * Everything the app needs to know about an instrument. To add one, write a
 * file that exports `defineInstrument({...})` and add it to `INSTRUMENTS` in
 * `registry.ts`.
 */
export interface InstrumentDefinition<K extends string = string> {
    /** A unique, stable identifier, saved in projects. */
    type: string;
    name: string;
    /** A few words on how it makes its sound, shown in the library. */
    description: string;
    /** One of `INSTRUMENT_CATEGORIES`, which groups it in the library. */
    category: string;
    /** Knobs in the instrument's editor, laid out like an effect's. */
    params: Record<K, EffectParamSpec>;
    createProcessor: (values: EffectValues<K>) => InstrumentProcessor<K>;
    /** What the library plays to preview it. Chords around middle C if left out. */
    preview?: PreviewNote[];
}

/** Checks an instrument against its own param names, then makes it listable. */
export const defineInstrument = <K extends string>(
    definition: InstrumentDefinition<K>
) => definition as unknown as InstrumentDefinition;

/**
 * Builds an instrument from a `VoicePool` and the nodes it runs through, such
 * as a filter, one after another.
 */
export const createPoolProcessor = <K extends string, O extends object>(
    pool: VoicePool<O>,
    nodes: Tone.ToneAudioNode[],
    update: (values: EffectValues<K>) => void,
    /**
     * For a graph that isn't one chain, such as parallel filters: the node
     * that leaves it, and every node `nodes` doesn't list, to dispose of.
     */
    branches?: { output: Tone.ToneAudioNode; nodes: Tone.ToneAudioNode[] }
): InstrumentProcessor<K> => {
    const chain = [pool.output, ...nodes];

    chain.slice(1).forEach((node, index) => chain[index].connect(node));

    return {
        output: branches?.output ?? chain[chain.length - 1],
        play: (pitch, time, duration, velocity) =>
            pool.play(pitch, time, duration, velocity),
        noteOn: (pitch, time, velocity) => pool.noteOn(pitch, time, velocity),
        noteOff: (pitch, time) => pool.noteOff(pitch, time),
        silence: (time) => pool.silence(time),
        update,
        dispose: () => {
            pool.dispose();
            [...nodes, ...(branches?.nodes ?? [])].forEach((node) =>
                node.dispose()
            );
        },
    };
};

/** A few chords around middle C, which suit most instruments. */
export const DEFAULT_PREVIEW: PreviewNote[] = [
    // C major, A minor, F major and G major, each struck and held.
    [60, 64, 67],
    [57, 60, 64],
    [53, 57, 60],
    [55, 59, 62],
].flatMap((chord, index) =>
    chord.map((note) => ({
        note,
        time: index * 0.6,
        duration: 0.5,
        velocity: 0.75,
    }))
);

/** An envelope time, such as an attack or release, on a log knob. */
export const timeParam = (
    label: string,
    min: number,
    max: number,
    defaultValue: number
): EffectParamSpec => ({
    label,
    min,
    max,
    default: defaultValue,
    scale: "log",
    format: formatSeconds,
});

/** A filter's cutoff frequency, on a log knob. */
export const cutoffParam = (
    defaultValue: number,
    min = 200,
    max = 16000
): EffectParamSpec => ({
    label: "Cutoff",
    min,
    max,
    default: defaultValue,
    scale: "log",
    format: formatHertz,
});

/** Runs `set` only when `value` differs from the last one it was given. */
export const createChangeGuard = <T>(set: (value: T) => void) => {
    let last: string | undefined;

    return (value: T) => {
        const key = JSON.stringify(value);

        if (key !== last) {
            last = key;
            set(value);
        }
    };
};
