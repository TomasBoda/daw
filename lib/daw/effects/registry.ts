import { createId, type EffectInstance } from "../tracks";
import { ChorusEffect } from "./ChorusEffect";
import { CompressorEffect } from "./CompressorEffect";
import { DistortionEffect } from "./DistortionEffect";
import type { EffectDefinition } from "./effect";
import { EqualizerEffect } from "./EqualizerEffect";
import { FeedbackDelayEffect } from "./FeedbackDelayEffect";
import { FreeverbEffect } from "./FreeverbEffect";
import { GraphicEqEffect } from "./GraphicEqEffect";
import { JCReverbEffect } from "./JCReverbEffect";
import { LimiterEffect } from "./LimiterEffect";
import { OverdriveEffect } from "./OverdriveEffect";
import { PhaserEffect } from "./PhaserEffect";
import { PitchShiftEffect } from "./PitchShiftEffect";
import { ReverbEffect } from "./ReverbEffect";
import { StereoWidenerEffect } from "./StereoWidenerEffect";
import { TremoloEffect } from "./TremoloEffect";

export interface EffectCategory {
    id: string;
    name: string;
}

/** How the effect menu groups effects, in Logic's order: alphabetical. */
export const EFFECT_CATEGORIES: EffectCategory[] = [
    { id: "delay", name: "Delay" },
    { id: "distortion", name: "Distortion" },
    { id: "dynamics", name: "Dynamics" },
    { id: "eq", name: "EQ" },
    { id: "imaging", name: "Imaging" },
    { id: "modulation", name: "Modulation" },
    { id: "pitch", name: "Pitch" },
    { id: "reverb", name: "Reverb" },
];

/**
 * Every effect the user can add. A new effect only needs adding here, with a
 * category from `EFFECT_CATEGORIES`. The menu lists each category's effects in
 * this order.
 */
export const EFFECTS: EffectDefinition[] = [
    EqualizerEffect,
    GraphicEqEffect,
    CompressorEffect,
    LimiterEffect,
    OverdriveEffect,
    DistortionEffect,
    ReverbEffect,
    FreeverbEffect,
    JCReverbEffect,
    FeedbackDelayEffect,
    ChorusEffect,
    PhaserEffect,
    TremoloEffect,
    PitchShiftEffect,
    StereoWidenerEffect,
];

export const getCategoryEffects = (categoryId: string) =>
    EFFECTS.filter(({ category }) => category === categoryId);

export const getEffectDefinition = (type: string) => {
    const definition = EFFECTS.find((effect) => effect.type === type);

    if (!definition) {
        throw new Error(`Unknown effect: ${type}`);
    }

    return definition;
};

/** Creates an effect for a track's chain, with every param at its default. */
export const createEffectInstance = (type: string): EffectInstance => ({
    id: createId("effect"),
    type,
    values: Object.fromEntries(
        Object.entries(getEffectDefinition(type).params).map(([key, spec]) => [
            key,
            spec.default,
        ])
    ),
    bypassed: false,
});

/**
 * Rebuilds an effect from a saved project. Params the file doesn't have keep
 * their defaults, so old projects still open after an effect gains a param.
 */
export const restoreEffectInstance = (
    type: string,
    savedValues: Record<string, unknown>,
    bypassed: boolean
): EffectInstance => {
    const effect = createEffectInstance(type);
    const definition = getEffectDefinition(type);
    const values = definition.upgradeValues?.(savedValues) ?? savedValues;

    for (const [key, spec] of Object.entries(definition.params)) {
        const saved = values[key];

        if (typeof saved === "number" && Number.isFinite(saved)) {
            effect.values[key] = Math.min(Math.max(saved, spec.min), spec.max);
        }
    }

    return { ...effect, bypassed };
};
