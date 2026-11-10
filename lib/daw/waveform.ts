/**
 * How finely the outline is traced. Enough for crisp detail up to 2.5 times the
 * default zoom; past that it stretches smoothly.
 */
export const WAVEFORM_COLUMNS_PER_SECOND = 120;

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
