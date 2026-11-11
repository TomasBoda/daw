import * as Tone from "tone";
import { createDrumPreview, createDrumProcessor } from "./drums";
import { cutoffParam, defineInstrument, timeParam } from "./instrument";

/** The quick bursts before a clap's tail, as several hands don't quite meet. */
const BURSTS = [0, 0.011, 0.022];
const BURST_DECAY = 0.01;

/** Band-passed noise struck in a few quick bursts, then a short tail. */
export const ClapInstrument = defineInstrument({
    type: "clap",
    name: "Clap",
    description: "Layered hand clap",
    category: "drums",
    params: {
        tone: { ...cutoffParam(1100, 500, 4000), label: "Tone" },
        decay: timeParam("Decay", 0.05, 0.6, 0.2),
    },
    createProcessor: (values) => {
        const output = new Tone.Volume(6);
        const filter = new Tone.Filter({
            type: "bandpass",
            frequency: values.tone,
            Q: 1.2,
        }).connect(output);
        const noise = new Tone.NoiseSynth({
            noise: { type: "white" },
            envelope: { attack: 0.001, decay: BURST_DECAY, sustain: 0 },
        }).connect(filter);
        let decay = values.decay;

        return createDrumProcessor({
            output,
            nodes: [noise, filter, output],
            synths: [noise],
            strike: (_pitch, time, velocity) =>
                BURSTS.forEach((offset, index) => {
                    // Read as each burst is scheduled, so only the last rings.
                    noise.envelope.decay =
                        index === BURSTS.length - 1 ? decay : BURST_DECAY;
                    noise.triggerAttack(time + offset, velocity);
                }),
            update: (next) => {
                filter.frequency.value = next.tone;
                decay = next.decay;
            },
        });
    },
    preview: createDrumPreview([4, 12, 20, 28]),
});
