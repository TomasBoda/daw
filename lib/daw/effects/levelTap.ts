import * as Tone from "tone";

/** Long enough to see every sample between two animation frames. */
const TAP_SAMPLES = 1024;
const FALL_DB_PER_SECOND = 30;

/**
 * Reads the peak level of what `source` outputs, for a meter in an effect's
 * editor, as the engine reads a track's. The engine disconnects a processor's
 * output when it rewires a chain, so pass a node before that final one.
 */
export const createLevelTap = (source: Tone.ToneAudioNode) => {
    // Two channels, as one would only read the left.
    const analyser = new Tone.Analyser({
        type: "waveform",
        size: TAP_SAMPLES,
        channels: 2,
    });
    let level = -Infinity;
    let readAt = 0;

    source.connect(analyser);

    /** The loudest sample of the last moment, from 0 to 1 at full scale. */
    const getPeak = () =>
        (analyser.getValue() as Float32Array[]).reduce(
            (loudest, samples) =>
                samples.reduce(
                    (max, sample) => Math.max(max, Math.abs(sample)),
                    loudest
                ),
            0
        );

    return {
        /**
         * The current peak in dB. It jumps up at once and falls at a fixed
         * rate, however often it is read, so a window and the effects panel
         * can show the same effect.
         */
        getLevel: () => {
            const now = performance.now();

            level = Math.max(
                Tone.gainToDb(getPeak()),
                level - (FALL_DB_PER_SECOND * (now - readAt)) / 1000
            );
            readAt = now;

            return level;
        },
        /** Whether nothing at all is coming out, as when the song is stopped. */
        isSilent: () => getPeak() === 0,
        dispose: () => analyser.dispose(),
    };
};

/** How fast a reduction reading lets go once the sound has stopped. */
const RELEASE_DB_PER_SECOND = 40;

/**
 * Reads how far a compressor is turning the sound down, in dB: 0 or below,
 * and without its automatic makeup gain. The browser stops running a
 * compressor that is fed silence, and its own reading then stays where it
 * was, so once `isSilent` says nothing comes out, this lets go by itself.
 */
export const createReductionReader = (
    compressor: Tone.Compressor,
    isSilent: () => boolean
) => {
    let reduction = 0;
    let readAt = 0;

    return () => {
        const now = performance.now();

        reduction = isSilent()
            ? Math.min(
                  reduction + (RELEASE_DB_PER_SECOND * (now - readAt)) / 1000,
                  0
              )
            : compressor.reduction;
        readAt = now;

        return reduction;
    };
};
