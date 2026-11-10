export type AudioFormat = "wav" | "mp3";

/** Studio-quality WAV, as Logic bounces by default. */
const WAV_BIT_DEPTH = 24;
const MP3_KILOBITS_PER_SECOND = 320;
/** One MP3 frame holds this many samples per channel. */
const MP3_FRAME_SAMPLES = 1152;
/** How many frames to encode before letting the page respond again. */
const MP3_FRAMES_PER_BATCH = 50;

const getChannels = (audio: AudioBuffer) =>
    Array.from({ length: audio.numberOfChannels }, (_, i) =>
        audio.getChannelData(i)
    );

const clamp = (sample: number) => Math.min(Math.max(sample, -1), 1);

/** Interleaved 24-bit PCM. Peaks over 0 dBFS clip, as they would on export. */
export const encodeWav = (audio: AudioBuffer) => {
    const channels = getChannels(audio);
    const bytesPerSample = WAV_BIT_DEPTH / 8;
    const blockAlign = channels.length * bytesPerSample;
    const dataSize = audio.length * blockAlign;
    const view = new DataView(new ArrayBuffer(44 + dataSize));
    const writeText = (offset: number, text: string) =>
        [...text].forEach((char, i) =>
            view.setUint8(offset + i, char.charCodeAt(0))
        );

    writeText(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeText(8, "WAVE");
    writeText(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels.length, true);
    view.setUint32(24, audio.sampleRate, true);
    view.setUint32(28, audio.sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, WAV_BIT_DEPTH, true);
    writeText(36, "data");
    view.setUint32(40, dataSize, true);

    const maxValue = 2 ** (WAV_BIT_DEPTH - 1) - 1;
    let offset = 44;

    for (let i = 0; i < audio.length; i++) {
        for (const samples of channels) {
            const value = Math.round(clamp(samples[i]) * maxValue);

            view.setUint8(offset, value & 0xff);
            view.setUint8(offset + 1, (value >> 8) & 0xff);
            view.setUint8(offset + 2, (value >> 16) & 0xff);
            offset += bytesPerSample;
        }
    }

    return new Blob([view.buffer], { type: "audio/wav" });
};

const toInt16 = (samples: Float32Array) =>
    Int16Array.from(samples, (sample) => Math.round(clamp(sample) * 0x7fff));

/**
 * Constant 320 kbps stereo. The encoder is loaded on first use, and the work
 * is split into batches so the page stays responsive on a long song.
 */
export const encodeMp3 = async (audio: AudioBuffer) => {
    const { Mp3Encoder } = await import("@breezystack/lamejs");
    const [left, right = left] = getChannels(audio);
    const encoder = new Mp3Encoder(
        2,
        audio.sampleRate,
        MP3_KILOBITS_PER_SECOND
    );
    const batchSamples = MP3_FRAME_SAMPLES * MP3_FRAMES_PER_BATCH;
    const chunks: Uint8Array[] = [];

    for (let start = 0; start < audio.length; start += batchSamples) {
        const end = Math.min(start + batchSamples, audio.length);

        chunks.push(
            new Uint8Array(
                encoder.encodeBuffer(
                    toInt16(left.subarray(start, end)),
                    toInt16(right.subarray(start, end))
                )
            )
        );
        await new Promise((resolve) => setTimeout(resolve));
    }

    chunks.push(new Uint8Array(encoder.flush()));

    return new Blob(chunks as BlobPart[], { type: "audio/mpeg" });
};

export const encodeAudio = (audio: AudioBuffer, format: AudioFormat) =>
    format === "wav" ? encodeWav(audio) : encodeMp3(audio);
