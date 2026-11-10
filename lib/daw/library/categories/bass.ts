import { Guitar } from "lucide-react";
import { defineLibraryCategory } from "../library";

export const Bass = defineLibraryCategory({
    id: "bass",
    name: "Bass",
    icon: Guitar,
    folder: "bass",
    sounds: [
        {
            file: "CMPH_Loops_108_Emin_bass_bass_108BPM_Eminor_BANDLAB.wav",
            name: "CMPH Loops Bass 1",
            bpm: 108,
            key: "E minor",
            bars: 4,
        },
        {
            file: "CMPH_Loops_108_D#min_bass_bass_108BPM_D♯minor_BANDLAB.wav",
            name: "CMPH Loops Bass 2",
            bpm: 108,
            key: "D♯ minor",
            bars: 4,
        },
        {
            file: "CMPH_Loops_105_Emaj_bass_bass_105BPM_Emajor_BANDLAB.wav",
            name: "CMPH Loops Bass 3",
            bpm: 105,
            key: "E major",
            bars: 4,
        },
        {
            file: "CMPH_Loops_105_Dmin_bass_bass_105BPM_Dminor_BANDLAB.wav",
            name: "CMPH Loops Bass 4",
            bpm: 105,
            key: "D minor",
            bars: 4,
        },
    ],
});
