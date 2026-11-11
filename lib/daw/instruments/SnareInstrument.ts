import * as Tone from "tone";
import { formatHertz, formatPercent } from "../format";
import { createDrumPreview, createDrumProcessor } from "./drums";
import { defineInstrument, timeParam } from "./instrument";

/** White noise through a high-pass, over a short pitched body. */
export const SnareInstrument = defineInstrument({
    type: "snare",
    name: "Snare",
    description: "Snappy noise over a tuned body",
    category: "drums",
    params: {
        tone: {
            label: "Tone",
            min: 0,
            max: 1,
            default: 0.5,
            format: formatPercent,
        },
        decay: timeParam("Decay", 0.05, 0.5, 0.18),
        body: {
            label: "Body",
            min: 120,
            max: 320,
            default: 185,
            scale: "log",
            format: formatHertz,
        },
    },
    createProcessor: (values) => {
        const output = new Tone.Volume(-6.5);
        const filter = new Tone.Filter({ type: "highpass" }).connect(output);
        const noise = new Tone.NoiseSynth({
            noise: { type: "white" },
            envelope: { attack: 0.001, decay: values.decay, sustain: 0 },
        }).connect(filter);
        const body = new Tone.Synth({
            oscillator: { type: "triangle" },
            envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.02 },
        }).connect(output);
        let bodyHz = values.body;

        // Brighter is a higher high-pass and less body.
        const setTone = (tone: number) => {
            filter.frequency.value = 900 + tone * 3600;
            body.volume.value = -4 - tone * 8;
        };

        setTone(values.tone);

        return createDrumProcessor({
            output,
            nodes: [noise, body, filter, output],
            synths: [noise, body],
            strike: (_pitch, time, velocity) => {
                noise.triggerAttack(time, velocity);
                body.triggerAttack(bodyHz, time, velocity);
            },
            update: (next) => {
                setTone(next.tone);
                noise.envelope.decay = next.decay;
                bodyHz = next.body;
            },
        });
    },
    preview: createDrumPreview([4, 12, 20, 28, { step: 30, velocity: 0.5 }]),
});
