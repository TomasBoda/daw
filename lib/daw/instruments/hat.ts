import * as Tone from "tone";
import type { EffectParamSpec } from "../effects/effect";
import { createDrumProcessor } from "./drums";
import { cutoffParam, timeParam } from "./instrument";

/** The knobs both hats share, at a hat's own decay range and default. */
export const createHatParams = (
    minDecay: number,
    maxDecay: number,
    decay: number
) => ({
    decay: timeParam("Decay", minDecay, maxDecay, decay),
    tone: {
        ...cutoffParam(5000, 2000, 12000),
        label: "Tone",
    } satisfies EffectParamSpec,
});

/**
 * A hi-hat: metallic FM partials through a high-pass, as cymbals are
 * usually synthesized. It sounds the same on every key.
 */
export const createHatProcessor = (
    values: Record<"decay" | "tone", number>,
    volume: number
) => {
    const output = new Tone.Volume(volume);
    const hat = new Tone.MetalSynth({
        harmonicity: 5.1,
        modulationIndex: 32,
        resonance: values.tone,
        octaves: 1.5,
        envelope: { attack: 0.001, decay: values.decay, release: 0.01 },
    }).connect(output);

    return createDrumProcessor<"decay" | "tone">({
        output,
        nodes: [hat, output],
        synths: [hat],
        strike: (_pitch, time, velocity) =>
            hat.triggerAttack(250, time, velocity),
        update: (next) => {
            hat.envelope.decay = next.decay;
            hat.resonance = next.tone;
        },
    });
};
