/**
 * Time-stretching by WSOLA (waveform similarity overlap-add): the audio is cut
 * into overlapping windows that are laid out at a new spacing, and each window
 * is nudged to where it best continues the one before, so the waveform stays
 * smooth and the pitch doesn't change.
 */

/** 46 ms at 44.1 kHz: a few periods of the lowest bass notes. */
const FRAME_SECONDS = 0.046;
/** How far a window may be nudged either way to line up with the last one. */
const SEARCH_SECONDS = 0.012;
/** The coarse search runs on audio averaged over this many samples. */
const DECIMATION = 8;

const createHannWindow = (size: number) =>
    Float32Array.from(
        { length: size },
        (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / size)
    );

/** Sums the channels and averages every `factor` samples, for the search. */
const createGuide = (channels: Float32Array[], factor: number) => {
    const length = Math.ceil(channels[0].length / factor);
    const guide = new Float32Array(length);

    for (const channel of channels) {
        for (let index = 0; index < channel.length; index++) {
            guide[Math.floor(index / factor)] += channel[index];
        }
    }

    return guide;
};

const sampleAt = (signal: Float32Array, index: number) =>
    index >= 0 && index < signal.length ? signal[index] : 0;

/**
 * How well the audio from `candidate` matches the audio from `target`, over
 * `length` samples, every `step`th sample. Normalised by the candidate's
 * energy, so a loud spot doesn't win just for being loud.
 */
const getSimilarity = (
    signal: Float32Array,
    target: number,
    candidate: number,
    length: number,
    step: number
) => {
    let product = 0;
    let energy = 0;

    for (let index = 0; index < length; index += step) {
        const value = sampleAt(signal, candidate + index);

        product += sampleAt(signal, target + index) * value;
        energy += value * value;
    }

    return energy > 0 ? product / Math.sqrt(energy) : 0;
};

/** The offset within ±`range` of `nominal` that best continues `target`. */
const findBestOffset = (
    signal: Float32Array,
    target: number,
    nominal: number,
    range: number,
    length: number,
    step = 1
) => {
    let best = 0;
    let bestSimilarity = -Infinity;

    for (let offset = -range; offset <= range; offset += step) {
        const similarity = getSimilarity(
            signal,
            target,
            nominal + offset,
            length,
            step
        );

        if (similarity > bestSimilarity) {
            bestSimilarity = similarity;
            best = offset;
        }
    }

    return best;
};

/**
 * Stretches audio to `ratio` times its length, keeping its pitch. Every channel
 * uses the same windows, so the stereo image holds together.
 */
export const stretchChannels = (
    channels: Float32Array[],
    sampleRate: number,
    ratio: number
): Float32Array[] => {
    const inputLength = channels[0]?.length ?? 0;
    const outputLength = Math.round(inputLength * ratio);

    if (inputLength === 0 || ratio === 1) {
        return channels.map((channel) => channel.slice());
    }

    const frameSize = 2 * Math.round((FRAME_SECONDS * sampleRate) / 2);
    const half = frameSize / 2;
    const outputHop = half;
    const inputHop = outputHop / ratio;
    const searchRange = Math.round(SEARCH_SECONDS * sampleRate);
    const window = createHannWindow(frameSize);
    const guide = createGuide(channels, 1);
    const coarseGuide = createGuide(channels, DECIMATION);
    const outputs = channels.map(() => new Float32Array(outputLength));
    const weights = new Float32Array(outputLength);
    // Where the last window was taken from, centred on its middle.
    let previousCentre = 0;

    for (let frame = 0; frame * outputHop < outputLength + half; frame++) {
        const outputCentre = frame * outputHop;
        let inputCentre = Math.round(frame * inputHop);

        if (frame > 0) {
            // The audio that would naturally follow the last window.
            const continuation = previousCentre + outputHop - half;
            const nominal = inputCentre - half;
            const coarse =
                findBestOffset(
                    coarseGuide,
                    Math.floor(continuation / DECIMATION),
                    Math.floor(nominal / DECIMATION),
                    Math.ceil(searchRange / DECIMATION),
                    Math.ceil(frameSize / DECIMATION)
                ) * DECIMATION;
            // Refines the coarse match sample by sample, over the overlap.
            const fine = findBestOffset(
                guide,
                continuation,
                nominal + coarse,
                DECIMATION,
                half
            );

            inputCentre += coarse + fine;
        }

        previousCentre = inputCentre;

        for (let index = 0; index < frameSize; index++) {
            const outputIndex = outputCentre - half + index;

            if (outputIndex < 0 || outputIndex >= outputLength) {
                continue;
            }

            const inputIndex = inputCentre - half + index;
            const gain = window[index];

            weights[outputIndex] += gain;
            channels.forEach((channel, channelIndex) => {
                outputs[channelIndex][outputIndex] +=
                    sampleAt(channel, inputIndex) * gain;
            });
        }
    }

    // Overlapping windows don't always add up to exactly 1, as at the ends.
    for (let index = 0; index < outputLength; index++) {
        if (weights[index] > 1e-3) {
            outputs.forEach((output) => {
                output[index] /= weights[index];
            });
        }
    }

    return outputs;
};
