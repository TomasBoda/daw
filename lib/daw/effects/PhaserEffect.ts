import * as Tone from "tone";
import { formatHertz, formatNumber, formatRate } from "../format";
import {
    defineEffect,
    EffectValues,
    mixParam,
    smoothTo,
    type EffectProcessor,
} from "./effect";

/** How long a replaced phaser keeps running while it fades out. */
const REPLACED_LINGER_MS = 100;

const params = {
    rate: {
        label: "Rate",
        min: 0.05,
        max: 10,
        default: 0.5,
        scale: "log" as const,
        format: formatRate,
    },
    octaves: {
        label: "Octaves",
        min: 0,
        max: 6,
        default: 3,
        format: (value: number) => `${value.toFixed(1)} oct`,
    },
    baseFrequency: {
        label: "Base Freq",
        min: 50,
        max: 5000,
        default: 350,
        scale: "log" as const,
        format: formatHertz,
    },
    q: {
        label: "Q",
        min: 0.1,
        max: 20,
        default: 10,
        scale: "log" as const,
        format: formatNumber,
    },
    stages: {
        label: "Stages",
        min: 1,
        max: 12,
        default: 10,
        step: 1,
        format: (value: number) => `${value}`,
    },
    // The notches come from the phase-shifted sound cancelling the dry, so
    // the effect is deepest at half and disappears at either end.
    mix: mixParam(0.5),
};

type PhaserParam = keyof typeof params;

interface PhaserVoice {
    phaser: Tone.Phaser;
    /** Fades this phaser in when it takes over, and out when it's replaced. */
    fader: Tone.Gain;
}

export const PhaserEffect = defineEffect({
    type: "phaser",
    name: "Phaser",
    category: "modulation",
    params,
    createProcessor: (values): EffectProcessor<PhaserParam> => {
        const input = new Tone.Gain();
        // Outside its notches the phase-shifted sound is in phase with the
        // dry, so the two are mixed in proportion. Tone's own wet is an
        // equal-power crossfade, which at half made all of that 3 dB louder.
        const dry = new Tone.Gain(1 - values.mix);
        const wet = new Tone.Gain(values.mix);
        const output = new Tone.Gain();
        const lingering = new Map<PhaserVoice, ReturnType<typeof setTimeout>>();

        input.connect(dry);
        dry.connect(output);
        wet.connect(output);

        const createVoice = (
            settings: EffectValues<PhaserParam>,
            level: number
        ): PhaserVoice => {
            const phaser = new Tone.Phaser({
                frequency: settings.rate,
                octaves: settings.octaves,
                baseFrequency: settings.baseFrequency,
                Q: settings.q,
                stages: settings.stages,
                wet: 1,
            });

            const fader = new Tone.Gain(level);

            input.chain(phaser, fader, wet);

            return { phaser, fader };
        };

        const disposeVoice = (voice: PhaserVoice) => {
            input.disconnect(voice.phaser);
            voice.phaser.dispose();
            voice.fader.dispose();
        };

        let voice = createVoice(values, 1);
        let current = { ...values };

        return {
            input,
            output,
            update: (next) => {
                smoothTo(dry.gain, 1 - next.mix);
                smoothTo(wet.gain, next.mix);

                // Tone builds a phaser's filters once, so another number of
                // stages takes a new phaser, crossfaded so it doesn't click.
                if (next.stages !== current.stages) {
                    const replaced = voice;

                    voice = createVoice(next, 0);
                    smoothTo(voice.fader.gain, 1);
                    smoothTo(replaced.fader.gain, 0);

                    lingering.set(
                        replaced,
                        setTimeout(() => {
                            lingering.delete(replaced);
                            disposeVoice(replaced);
                        }, REPLACED_LINGER_MS)
                    );

                    current = { ...next };

                    return;
                }

                const { phaser } = voice;

                smoothTo(phaser.frequency, next.rate);
                smoothTo(phaser.Q, next.q);

                // These set the sweep's range at once rather than ramping, so
                // only touch them when they change.
                if (next.baseFrequency !== current.baseFrequency) {
                    phaser.baseFrequency = next.baseFrequency;
                }

                if (next.octaves !== current.octaves) {
                    phaser.octaves = next.octaves;
                }

                current = { ...next };
            },
            dispose: () => {
                lingering.forEach((timer, replaced) => {
                    clearTimeout(timer);
                    disposeVoice(replaced);
                });

                disposeVoice(voice);
                [input, dry, wet, output].forEach((node) => node.dispose());
            },
        };
    },
});
