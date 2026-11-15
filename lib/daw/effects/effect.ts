import type { ComponentType, ReactNode } from "react";
import type * as Tone from "tone";
import { formatPercent } from "../format";

export interface EffectParamSpec {
    label: string;
    min: number;
    max: number;
    default: number;
    /** How the knob travels. Use "log" for frequencies and times. */
    scale?: "linear" | "log";
    /** Snaps the knob to multiples of this, such as whole semitones. */
    step?: number;
    format: (value: number) => string;
}

export type EffectValues<K extends string = string> = Record<K, number>;

/** The audio side of a running effect, created once per effect in a chain. */
export interface EffectProcessor<K extends string = string> {
    input: Tone.ToneAudioNode;
    output: Tone.ToneAudioNode;
    /** Called with all values whenever the user changes one. */
    update: (values: EffectValues<K>) => void;
    dispose: () => void;
    /**
     * For an effect that builds itself asynchronously, resolves once it can
     * process audio. A bounce waits for it, or the start would be dry.
     */
    ready?: Promise<unknown>;
}

export interface EffectEditorProps<
    K extends string = string,
    P extends EffectProcessor<K> = EffectProcessor<K>,
> {
    values: EffectValues<K>;
    /** A ready-made knob for every param, to place anywhere in the layout. */
    knobs: Record<K, ReactNode>;
    /** Changes a param from the editor's own controls, such as a graph. */
    setValue: (param: K, value: number) => void;
    /**
     * The running processor, for live readouts such as meters. Call it from an
     * animation loop: it is undefined until the audio side has been created.
     */
    getProcessor: () => P | undefined;
}

/**
 * Everything the app needs to know about an effect. To add a new one, write a
 * file that exports `defineEffect({...})` and add it to `EFFECTS` in
 * `registry.ts`.
 */
export interface EffectDefinition<
    K extends string = string,
    P extends EffectProcessor<K> = EffectProcessor<K>,
> {
    /** A unique, stable identifier. */
    type: string;
    name: string;
    /** One of `EFFECT_CATEGORIES`, which groups it in the effect menu. */
    category: string;
    params: Record<K, EffectParamSpec>;
    createProcessor: (values: EffectValues<K>) => P;
    /**
     * Turns the values of a saved project into today's, for an effect whose
     * params have changed since, so old projects still sound as they did.
     */
    upgradeValues?: (saved: Record<string, unknown>) => Record<string, unknown>;
    /** Lays out the effect's window. Leave out for a plain grid of knobs. */
    Editor?: ComponentType<EffectEditorProps<K, P>>;
}

/** Checks an effect against its own param names, then makes it listable. */
export const defineEffect = <
    K extends string,
    P extends EffectProcessor<K> = EffectProcessor<K>,
>(
    definition: EffectDefinition<K, P>
) => definition as unknown as EffectDefinition;

/** Builds a processor from nodes that run one after another. */
export const createSerialProcessor = <K extends string>(
    nodes: Tone.ToneAudioNode[],
    update: (values: EffectValues<K>) => void
): EffectProcessor<K> => {
    nodes.slice(1).forEach((node, index) => nodes[index].connect(node));

    return {
        input: nodes[0],
        output: nodes[nodes.length - 1],
        update,
        dispose: () => nodes.forEach((node) => node.dispose()),
    };
};

const SMOOTHING_SECONDS = 0.02;

/** The parts of a Tone `Param` or `Signal` that `smoothTo` uses. */
interface SmoothableParam<T> {
    now: () => number;
    getValueAtTime: (time: number) => T;
    setValueAtTime: (value: T, time: number) => unknown;
    cancelAndHoldAtTime: (time: number) => unknown;
    linearRampToValueAtTime: (value: number, endTime: number) => unknown;
}

/**
 * Moves an audio param without clicks. Tone's `rampTo` is exponential for
 * decibels, which is invalid for the negative values filters and compressors
 * use. Its `linearRampTo` swaps a current value of exactly 0 for 1e-7 first,
 * which throws on a param whose maximum is 0, such as a threshold turned all
 * the way up. So this holds the current value itself, then ramps.
 */
export const smoothTo = <T>(param: SmoothableParam<T>, value: number) => {
    const now = param.now();
    const current = param.getValueAtTime(now);

    param.cancelAndHoldAtTime(now);
    param.setValueAtTime(current, now);
    param.linearRampToValueAtTime(value, now + SMOOTHING_SECONDS);
};

/**
 * For an effect built on Tone's AudioWorklet nodes, such as the comb filters of
 * its algorithmic reverbs, resolves once those nodes exist. Tone loads the
 * worklet module in the background and only then creates them, so until this
 * resolves nothing passes through them, and a bounce would start dry.
 */
export const whenWorkletsReady = (node: Tone.ToneAudioNode) => {
    // Tone keeps this protected, but nothing public says when it's done.
    const context = node.context as unknown as {
        workletsAreReady: () => Promise<void>;
    };

    // Tone creates the nodes in its own callbacks on the same promise, so wait
    // for a task after it settles, by when every one of those has run.
    return context
        .workletsAreReady()
        .then(() => new Promise<void>((resolve) => setTimeout(resolve)));
};

/** The dry/wet balance knob, which most effects share. */
export const mixParam = (defaultValue: number): EffectParamSpec => ({
    label: "Mix",
    min: 0,
    max: 1,
    default: defaultValue,
    format: formatPercent,
});
