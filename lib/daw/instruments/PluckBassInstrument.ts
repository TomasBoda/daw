import * as Tone from "tone";
import { formatNumber } from "../format";
import { BASS_PREVIEW } from "./AnalogBassInstrument";
import {
    createPoolProcessor,
    cutoffParam,
    defineInstrument,
    timeParam,
} from "./instrument";
import { VoicePool } from "./VoicePool";

/** A round, short bass: the filter snaps open and shut on every note. */
export const PluckBassInstrument = defineInstrument({
    type: "pluck-bass",
    name: "Pluck Bass",
    description: "Short, round and funky",
    category: "bass",
    params: {
        cutoff: cutoffParam(150, 50, 1500),
        decay: timeParam("Decay", 0.05, 1, 0.2),
        resonance: {
            label: "Resonance",
            min: 0.5,
            max: 12,
            default: 3,
            scale: "log",
            format: formatNumber,
        },
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.MonoSynth,
            {
                oscillator: { type: "sawtooth" },
                filter: { type: "lowpass", rolloff: -24, Q: values.resonance },
                envelope: {
                    attack: 0.002,
                    decay: 0.3,
                    sustain: 0.2,
                    release: 0.08,
                },
                filterEnvelope: {
                    attack: 0.001,
                    decay: values.decay,
                    sustain: 0,
                    release: 0.1,
                    baseFrequency: values.cutoff,
                    octaves: 3.5,
                },
            },
            -10
        );

        return createPoolProcessor(synth, [], (next) =>
            synth.set({
                filter: { Q: next.resonance },
                filterEnvelope: {
                    decay: next.decay,
                    baseFrequency: next.cutoff,
                },
            })
        );
    },
    preview: BASS_PREVIEW,
});
