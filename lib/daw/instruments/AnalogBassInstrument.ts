import * as Tone from "tone";
import { formatNumber } from "../format";
import {
    createPoolProcessor,
    cutoffParam,
    defineInstrument,
    timeParam,
    type PreviewNote,
} from "./instrument";
import { VoicePool } from "./VoicePool";

/** A bassline around C2, shared by the bass instruments' previews. */
export const BASS_PREVIEW: PreviewNote[] = [36, 36, 48, 36, 43, 36, 46, 48].map(
    (note, index) => ({
        note,
        time: index * 0.25,
        duration: 0.2,
        velocity: index % 2 === 0 ? 0.9 : 0.7,
    })
);

/**
 * A sawtooth through a resonant 24 dB low-pass whose own envelope sweeps it
 * open on every note, for the squelch of a classic analog bass.
 */
export const AnalogBassInstrument = defineInstrument({
    type: "analog-bass",
    name: "Analog Bass",
    description: "Saw through a swept resonant filter",
    category: "bass",
    params: {
        cutoff: cutoffParam(120, 40, 2000),
        envelope: {
            label: "Env Amount",
            min: 0,
            max: 6,
            default: 3.5,
            format: (value) => `${value.toFixed(1)} oct`,
        },
        resonance: {
            label: "Resonance",
            min: 0.5,
            max: 15,
            default: 2,
            scale: "log",
            format: formatNumber,
        },
        decay: timeParam("Decay", 0.05, 2, 0.35),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.MonoSynth,
            {
                oscillator: { type: "sawtooth" },
                filter: { type: "lowpass", rolloff: -24, Q: values.resonance },
                envelope: {
                    attack: 0.003,
                    decay: 0.3,
                    sustain: 0.7,
                    release: 0.12,
                },
                filterEnvelope: {
                    attack: 0.002,
                    decay: values.decay,
                    sustain: 0.15,
                    release: 0.2,
                    baseFrequency: values.cutoff,
                    octaves: values.envelope,
                },
            },
            -8
        );

        return createPoolProcessor(synth, [], (next) =>
            synth.set({
                filter: { Q: next.resonance },
                filterEnvelope: {
                    decay: next.decay,
                    baseFrequency: next.cutoff,
                    octaves: next.envelope,
                },
            })
        );
    },
    preview: BASS_PREVIEW,
});
