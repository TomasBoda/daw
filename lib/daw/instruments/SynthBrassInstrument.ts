import * as Tone from "tone";
import { createPoolProcessor, defineInstrument, timeParam } from "./instrument";
import { VoicePool } from "./VoicePool";

/**
 * Sawtooths whose filter swells open on every note, the brassy "blat" of a
 * synth horn section.
 */
export const SynthBrassInstrument = defineInstrument({
    type: "synth-brass",
    name: "Synth Brass",
    description: "Brassy stabs with a filter swell",
    category: "pads",
    params: {
        swell: timeParam("Swell", 0.01, 0.5, 0.08),
        brightness: {
            label: "Brightness",
            min: 1,
            max: 5,
            default: 3.2,
            format: (value) => `${value.toFixed(1)} oct`,
        },
        release: timeParam("Release", 0.05, 1.5, 0.25),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.MonoSynth,
            {
                oscillator: { type: "sawtooth" },
                filter: { type: "lowpass", rolloff: -24, Q: 1 },
                envelope: {
                    attack: 0.03,
                    decay: 0.2,
                    sustain: 0.8,
                    release: values.release,
                },
                filterEnvelope: {
                    attack: values.swell,
                    decay: 0.4,
                    sustain: 0.5,
                    release: values.release,
                    baseFrequency: 250,
                    octaves: values.brightness,
                },
            },
            -14
        );

        return createPoolProcessor(synth, [], (next) =>
            synth.set({
                envelope: { release: next.release },
                filterEnvelope: {
                    attack: next.swell,
                    release: next.release,
                    octaves: next.brightness,
                },
            })
        );
    },
    preview: [
        [60, 64, 67],
        [62, 65, 69],
        [64, 67, 72],
    ].flatMap((chord, index) =>
        chord.map((note) => ({
            note,
            time: index * 0.5,
            duration: index === 2 ? 0.9 : 0.3,
            velocity: 0.85,
        }))
    ),
});
