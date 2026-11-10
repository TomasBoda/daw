export type AudioFormat = "wav" | "mp3";

/** One MP3 frame holds this many samples per channel. */
const MP3_FRAME_SAMPLES = 1152;
/** How many frames to encode before letting the page respond again. */
const MP3_FRAMES_PER_BATCH = 50;
/** MP3 has no rate above this, so faster bounces can't be MP3s. */
export const MAX_MP3_SAMPLE_RATE = 48000;

const WAV_FORMAT_PCM = 1;
const WAV_FORMAT_FLOAT = 3;

const getChannels = (audio: AudioBuffer) =>
    Array.from({ length: audio.numberOfChannels }, (_, i) =>
        audio.getChannelData(i)
    );

const clamp = (sample: number) => Math.min(Math.max(sample, -1), 1);

/** A rough file size in bytes, to show before bouncing. */
export const estimateFileSize = (
    seconds: number,
    format: AudioFormat,
    {
        bitDepth,
        bitrate,
        sampleRate,
    }: {
        bitDepth: number;
        bitrate: number;
        sampleRate: number;
    }
) =>
    format === "wav"
        ? seconds * sampleRate * 2 * (bitDepth / 8)
        : (seconds * bitrate * 1000) / 8;

/**
 * Interleaved PCM at 16 or 24 bits, where peaks over 0 dBFS clip, or 32-bit
 * float, which keeps them.
 */
export const encodeWav = (audio: AudioBuffer, bitDepth: 16 | 24 | 32) => {
    const channels = getChannels(audio);
    const isFloat = bitDepth === 32;
    const bytesPerSample = bitDepth / 8;
    const blockAlign = channels.length * bytesPerSample;
    const dataSize = audio.length * blockAlign;
    // Float WAVs need the extended format chunk and a fact chunk.
    const formatSize = isFloat ? 18 : 16;
    const factSize = isFloat ? 12 : 0;
    const headerSize = 12 + 8 + formatSize + factSize + 8;
    const view = new DataView(new ArrayBuffer(headerSize + dataSize));
    let offset = 0;

    const writeText = (text: string) => {
        [...text].forEach((char) =>
            view.setUint8(offset++, char.charCodeAt(0))
        );
    };
    const writeUint32 = (value: number) => {
        view.setUint32(offset, value, true);
        offset += 4;
    };
    const writeUint16 = (value: number) => {
        view.setUint16(offset, value, true);
        offset += 2;
    };

    writeText("RIFF");
    writeUint32(headerSize - 8 + dataSize);
    writeText("WAVE");
    writeText("fmt ");
    writeUint32(formatSize);
    writeUint16(isFloat ? WAV_FORMAT_FLOAT : WAV_FORMAT_PCM);
    writeUint16(channels.length);
    writeUint32(audio.sampleRate);
    writeUint32(audio.sampleRate * blockAlign);
    writeUint16(blockAlign);
    writeUint16(bitDepth);

    if (isFloat) {
        writeUint16(0);
        writeText("fact");
        writeUint32(4);
        writeUint32(audio.length);
    }

    writeText("data");
    writeUint32(dataSize);

    const maxValue = 2 ** (bitDepth - 1) - 1;

    for (let i = 0; i < audio.length; i++) {
        for (const samples of channels) {
            if (isFloat) {
                view.setFloat32(offset, samples[i], true);
            } else if (bitDepth === 16) {
                view.setInt16(
                    offset,
                    Math.round(clamp(samples[i]) * maxValue),
                    true
                );
            } else {
                const value = Math.round(clamp(samples[i]) * maxValue);

                view.setUint8(offset, value & 0xff);
                view.setUint8(offset + 1, (value >> 8) & 0xff);
                view.setUint8(offset + 2, (value >> 16) & 0xff);
            }

            offset += bytesPerSample;
        }
    }

    return new Blob([view.buffer], { type: "audio/wav" });
};

const toInt16 = (samples: Float32Array) =>
    Int16Array.from(samples, (sample) => Math.round(clamp(sample) * 0x7fff));

/**
 * Constant-bitrate stereo. The encoder is loaded on first use, and the work is
 * split into batches so the page stays responsive on a long song.
 */
export const encodeMp3 = async (audio: AudioBuffer, bitrate: number) => {
    const { Mp3Encoder } = await import("@breezystack/lamejs");
    const [left, right = left] = getChannels(audio);
    const encoder = new Mp3Encoder(2, audio.sampleRate, bitrate);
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
