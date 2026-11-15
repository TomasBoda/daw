import * as Tone from "tone";
import { formatPercent } from "../format";
import { defineEffect, mixParam, smoothTo, whenWorkletsReady } from "./effect";

/**
 * Room Size spans a small room's 0.5 s of decay to a hall's 9 s, close to
 * Freeverb's. Below Tone's 0.3 there is little more than a single echo, and
 * at its 1 one comb filter feeds back 99.9%, so the tail would ring on for
 * minutes and build up on held notes.
 */
const MIN_ROOM_SIZE = 0.3;
const MAX_ROOM_SIZE = 0.95;

/**
 * Brings the reverb's level in line with Reverb's at the same decay. JC Reverb
 * mixes both channels into one before its comb filters, so a mono sound comes
 * out 3 dB louder than wide stereo, and this sits between the two.
 */
const WET_GAIN_DB = -19;

const toToneRoomSize = (roomSize: number) =>
    MIN_ROOM_SIZE + (MAX_ROOM_SIZE - MIN_ROOM_SIZE) * roomSize;

export const JCReverbEffect = defineEffect({
    type: "jc-reverb",
    name: "JC Reverb",
    category: "reverb",
    params: {
        roomSize: {
            label: "Room Size",
            min: 0,
            max: 1,
            default: 0.5,
            format: formatPercent,
        },
        mix: mixParam(0.3),
    },
    createProcessor: (values) => {
        const input = new Tone.Gain();
        const reverb = new Tone.JCReverb({
            roomSize: toToneRoomSize(values.roomSize),
            wet: 1,
        });

        const level = new Tone.Gain(Tone.dbToGain(WET_GAIN_DB));
        const dryWet = new Tone.CrossFade(values.mix);

        input.connect(dryWet.a);
        input.chain(reverb, level, dryWet.b);

        return {
            input,
            output: dryWet,
            update: (next) => {
                smoothTo(reverb.roomSize, toToneRoomSize(next.roomSize));
                smoothTo(dryWet.fade, next.mix);
            },
            dispose: () => {
                [input, reverb, level, dryWet].forEach((node) =>
                    node.dispose()
                );
            },
            ready: whenWorkletsReady(reverb),
        };
    },
});
