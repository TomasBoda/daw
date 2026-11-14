import { WAVEFORM_COLUMNS_PER_SECOND } from "../constants";
import type { AudioRegion, Track } from "./tracks";

/**
 * Traces the audio's real min and max levels as an SVG outline, with x in
 * columns and y from 0 (full scale up) to 2 (full scale down). It's stretched
 * to the region's width at whatever the zoom is.
 */
export const createWaveform = (buffer: AudioBuffer) => {
    const width = Math.ceil(buffer.duration * WAVEFORM_COLUMNS_PER_SECOND);
    const samplesPerColumn = buffer.length / width;
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
        buffer.getChannelData(c)
    );
    const top: string[] = [];
    const bottom: string[] = [];

    for (let x = 0; x < width; x++) {
        const firstSample = Math.floor(x * samplesPerColumn);
        const endSample = Math.floor((x + 1) * samplesPerColumn);
        let min = 0;
        let max = 0;

        for (const samples of channels) {
            for (let i = firstSample; i < endSample; i++) {
                min = Math.min(min, samples[i]);
                max = Math.max(max, samples[i]);
            }
        }

        top.push(`${x + 0.5} ${(1 - max).toFixed(3)}`);
        bottom.push(`${x + 0.5} ${(1 - min).toFixed(3)}`);
    }

    return `M${[...top, ...bottom.reverse()].join("L")}Z`;
};

/**
 * Reads back how loud each column of an outline is, from 0 to 1 at full
 * scale. The outline is all that's kept of the audio's shape, in the disk
 * cache too, so its levels come from it rather than from another file.
 * It scans the text by hand, in about half the time of splitting it into its
 * points (2 ms for four minutes of audio), as a large project reads every
 * outline when it opens.
 */
export const readWaveformPeaks = (waveform: string) => {
    const levels: number[] = [];

    // Each point is "x y", so every y follows a space.
    for (
        let space = waveform.indexOf(" ");
        space !== -1;
        space = waveform.indexOf(" ", space + 1)
    ) {
        let index = space + 1;
        let digits = 0;
        let divisor = 0;
        const isNegative = waveform.charCodeAt(index) === 45;

        if (isNegative) {
            index++;
        }

        for (; ; index++) {
            const code = waveform.charCodeAt(index);

            if (code === 46) {
                divisor = 1;
            } else if (code >= 48 && code <= 57) {
                digits = digits * 10 + code - 48;
                divisor *= 10;
            } else {
                break;
            }
        }

        levels.push(((isNegative ? -1 : 1) * digits) / (divisor || 1));
    }

    // The tops of every column come first, then the bottoms, back to front.
    const width = levels.length / 2;

    return Float32Array.from({ length: width }, (_, column) =>
        Math.max(1 - levels[column], levels[levels.length - 1 - column] - 1, 0)
    );
};

/**
 * The columns of its audio's outline a region shows. The outline is traced
 * from the original audio, so a stretched region spreads fewer columns over
 * its length.
 */
export const getWaveformColumns = ({
    offset,
    duration,
    stretch,
}: Pick<AudioRegion, "offset" | "duration" | "stretch">) => ({
    start: (offset / stretch) * WAVEFORM_COLUMNS_PER_SECOND,
    width: (duration / stretch) * WAVEFORM_COLUMNS_PER_SECOND,
});

/** How much of the lane the loudest waveform fills, leaving its peaks clear. */
const LOUDEST_HEIGHT = 0.95;
/**
 * The most waveforms are magnified, 40 dB, so a song holding nothing but
 * near silence doesn't draw its noise floor as a full wave.
 */
const MAX_WAVEFORM_SCALE = 100;

/**
 * How much taller than full scale every waveform is drawn, so the loudest
 * region of the song fills its lane. Audio rarely comes near full scale, so
 * drawn against it most waveforms were slivers. One scale for the whole song
 * keeps every region the right size beside the others. It goes by the audio
 * alone, as in Logic: faders leave the waveforms as they are, so mixing
 * never makes them jump.
 */
export const getWaveformScale = (
    tracks: Track[],
    getPeak: (region: AudioRegion) => number
) => {
    let loudest = 0;

    for (const { regions } of tracks) {
        for (const region of regions) {
            if (region.kind === "audio") {
                loudest = Math.max(loudest, getPeak(region));
            }
        }
    }

    return loudest > 0
        ? Math.min(LOUDEST_HEIGHT / loudest, MAX_WAVEFORM_SCALE)
        : 1;
};
