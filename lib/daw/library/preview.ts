import * as Tone from "tone";

/** Keeps previews from towering over the mix, whose tracks start at −12 dB. */
const PREVIEW_VOLUME_DB = -6;
/** Long enough that stopping mid-waveform doesn't click. */
const PREVIEW_FADE_SECONDS = 0.01;

export interface PreviewState {
    soundId: string;
    /** "loading" while the sound is fetched and decoded the first time. */
    status: "loading" | "playing";
}

type Listener = () => void;

/**
 * Plays one library sound at a time, apart from the song. It goes straight to
 * the speakers, like the metronome, so the transport, solo and the master's
 * fader and effects don't touch it.
 */
export class LibraryPreview {
    private buffers = new Map<string, Promise<AudioBuffer>>();
    private output: Tone.Volume | null = null;
    private player: Tone.Player | null = null;
    private state: PreviewState | null = null;
    /** Counts requests, so a sound still loading can't start after another. */
    private request = 0;
    private listeners = new Set<Listener>();

    /** Plays a sound from its start, replacing any preview already playing. */
    async play(soundId: string, loadFile: () => Promise<File>) {
        const request = ++this.request;

        this.stopPlayer();
        this.setState({ soundId, status: "loading" });

        try {
            // Straight from the click, which the browser needs to allow audio.
            const started = Tone.start();
            const buffer = await this.getBuffer(soundId, loadFile);

            await started;

            if (request !== this.request) {
                return;
            }

            const player = new Tone.Player(buffer).connect(this.getOutput());

            player.fadeOut = PREVIEW_FADE_SECONDS;

            player.onstop = () => {
                // Only a sound that ended by itself, not one replaced or stopped.
                if (this.player === player) {
                    this.stopPlayer();
                    this.setState(null);
                }
            };
            this.player = player;
            player.start();
            this.setState({ soundId, status: "playing" });
        } catch (error) {
            if (request === this.request) {
                this.setState(null);
            }

            throw error;
        }
    }

    stop = () => {
        this.request++;
        this.stopPlayer();
        this.setState(null);
    };

    subscribe = (listener: Listener) => {
        this.listeners.add(listener);

        return () => {
            this.listeners.delete(listener);
        };
    };

    getState = () => this.state;

    private getBuffer(soundId: string, loadFile: () => Promise<File>) {
        let buffer = this.buffers.get(soundId);

        if (!buffer) {
            buffer = loadFile()
                .then(async (file) =>
                    Tone.getContext().decodeAudioData(await file.arrayBuffer())
                )
                .catch((error) => {
                    this.buffers.delete(soundId);

                    throw error;
                });
            this.buffers.set(soundId, buffer);
        }

        return buffer;
    }

    private getOutput() {
        this.output ??= new Tone.Volume(PREVIEW_VOLUME_DB).toDestination();

        return this.output;
    }

    private stopPlayer() {
        const player = this.player;

        if (!player) {
            return;
        }

        this.player = null;
        player.stop();
        // Once the fade out has finished.
        setTimeout(() => player.dispose(), PREVIEW_FADE_SECONDS * 1000 + 50);
    }

    private setState(state: PreviewState | null) {
        this.state = state;
        this.listeners.forEach((listener) => listener());
    }
}
