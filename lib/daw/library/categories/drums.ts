import { Drum } from "lucide-react";
import { defineLibraryCategory } from "../library";

export const Drums = defineLibraryCategory({
    id: "drums",
    name: "Drums",
    icon: Drum,
    folder: "drums",
    sounds: [
        {
            file: "TLVD_VintageKit_100_Drums_4bar_30_drum_100BPM_BANDLAB.wav",
            name: "Vintage Kit 30",
            bpm: 100,
            bars: 4,
        },
        {
            file: "TLVD_VintageKit_100_Drums_4bar_31_drum_100BPM_BANDLAB.wav",
            name: "Vintage Kit 31",
            bpm: 100,
            bars: 4,
        },
        {
            file: "TLVD_VintageKit_100_Drums_4bar_32_drum_100BPM_BANDLAB.wav",
            name: "Vintage Kit 32",
            bpm: 100,
            bars: 4,
        },
        {
            file: "TLVD_VintageKit_100_Drums_4bar_33_drum_100BPM_BANDLAB.wav",
            name: "Vintage Kit 33",
            bpm: 100,
            bars: 4,
        },
        {
            file: "TLVD_VintageKit_100_Drums_4bar_34_drum_100BPM_BANDLAB.wav",
            name: "Vintage Kit 34",
            bpm: 100,
            bars: 4,
        },
    ],
});
