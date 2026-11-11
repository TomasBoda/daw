import * as Tone from "tone";
import { createDrumPreview, createDrumProcessor } from "./drums";
import { cutoffParam, defineInstrument, timeParam } from "./instrument";

/** A crash cymbal: dense metallic partials with a long wash. */
export const CrashInstrument = defineInstrument({
    type: "crash",
    name: "Crash",
    description: "Washy crash cymbal",
    category: "drums",
    params: {
        decay: timeParam("Decay", 0.5, 4, 1.6),
        tone: { ...cutoffParam(3500, 1500, 9000), label: "Tone" },
    },
    createProcessor: (values) => {
        const output = new Tone.Volume(-16);
        const crash = new Tone.MetalSynth({
            harmonicity: 5.1,
            modulationIndex: 40,
            resonance: values.tone,
            octaves: 1,
            envelope: { attack: 0.001, decay: values.decay, release: 0.3 },
        }).connect(output);

        return createDrumProcessor({
            output,
            nodes: [crash, output],
            synths: [crash],
            strike: (_pitch, time, velocity) =>
                crash.triggerAttack(300, time, velocity),
            update: (next) => {
                crash.envelope.decay = next.decay;
                crash.resonance = next.tone;
            },
        });
    },
    preview: createDrumPreview([0, 16]),
});
