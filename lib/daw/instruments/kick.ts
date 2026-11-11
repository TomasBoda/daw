import * as Tone from "tone";
import type { EffectParamSpec } from "../effects/effect";
import { formatHertz, formatNumber } from "../format";
import {
    createDrumPreview,
    createDrumProcessor,
    getDrumFrequency,
} from "./drums";
import { timeParam } from "./instrument";

interface KickSettings {
    tune: number;
    decay: number;
    /** How many octaves above its note the pitch sweep starts. */
    punch: number;
    pitchDecay: number;
    volume: number;
}

/** The knobs both kicks share, at a kick's own defaults. */
export const createKickParams = ({ tune, decay, punch }: KickSettings) => ({
    tune: {
        label: "Tune",
        min: 30,
        max: 90,
        default: tune,
        scale: "log",
        format: formatHertz,
    } satisfies EffectParamSpec,
    decay: timeParam("Decay", 0.1, 2, decay),
    punch: {
        label: "Punch",
        min: 1,
        max: 8,
        default: punch,
        format: formatNumber,
    } satisfies EffectParamSpec,
});

type KickParam = keyof ReturnType<typeof createKickParams>;

/**
 * A kick drum: a sine that sweeps down from `punch` octaves above its pitch.
 * It follows the key, with middle C at its Tune knob.
 */
export const createKickProcessor = (
    settings: KickSettings,
    values: Record<KickParam, number>
) => {
    const output = new Tone.Volume(settings.volume);
    const kick = new Tone.MembraneSynth({
        octaves: values.punch,
        pitchDecay: settings.pitchDecay,
        envelope: {
            attack: 0.001,
            decay: values.decay,
            sustain: 0,
            release: 0.05,
        },
    }).connect(output);
    let tune = values.tune;

    return createDrumProcessor<KickParam>({
        output,
        nodes: [kick, output],
        synths: [kick],
        strike: (pitch, time, velocity) =>
            kick.triggerAttack(getDrumFrequency(tune, pitch), time, velocity),
        update: (next) => {
            tune = next.tune;
            kick.octaves = next.punch;
            kick.envelope.decay = next.decay;
        },
    });
};

/** Four on the floor, with a pickup into the second bar. */
export const KICK_PREVIEW = createDrumPreview([
    0, 4, 8, 12, 14, 16, 20, 24, 28,
]);
