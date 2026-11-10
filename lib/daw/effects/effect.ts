import type { ComponentType, ReactNode } from "react";
import type * as Tone from "tone";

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
    params: Record<K, EffectParamSpec>;
    createProcessor: (values: EffectValues<K>) => P;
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

/**
 * Moves an audio param without clicks. Tone's `rampTo` is exponential for
 * decibels, which is invalid for the negative values filters and compressors
 * use.
 */
export const smoothTo = (
    param: { linearRampTo: (value: number, rampTime: number) => unknown },
    value: number
) => {
    param.linearRampTo(value, SMOOTHING_SECONDS);
};

export const formatDecibels = (value: number) =>
    `${value > 0 ? "+" : ""}${value.toFixed(1)} dB`;

export const formatHertz = (value: number) =>
    value >= 1000
        ? `${(value / 1000).toFixed(1)} kHz`
        : `${Math.round(value)} Hz`;

export const formatMilliseconds = (seconds: number) =>
    `${(seconds * 1000).toFixed(seconds < 0.01 ? 1 : 0)} ms`;

export const formatRatio = (value: number) => `${value.toFixed(1)}:1`;

export const formatNumber = (value: number) => value.toFixed(2);

export const formatPercent = (value: number) => `${Math.round(value * 100)}%`;

export const formatSeconds = (seconds: number) =>
    seconds < 1 ? formatMilliseconds(seconds) : `${seconds.toFixed(2)} s`;

export const formatRate = (value: number) => `${value.toFixed(2)} Hz`;

export const formatDegrees = (value: number) => `${Math.round(value)}°`;

/** The dry/wet balance knob, which most effects share. */
export const mixParam = (defaultValue: number): EffectParamSpec => ({
    label: "Mix",
    min: 0,
    max: 1,
    default: defaultValue,
    format: formatPercent,
});
