import * as Tone from "tone";
import type { EffectValues } from "../effects/effect";
import {
    DEFAULT_PREVIEW,
    type InstrumentDefinition,
} from "../instruments/instrument";

/** Keeps previews from towering over the mix, whose tracks start at −12 dB. */
const PREVIEW_VOLUME_DB = -6;
/** Long enough that stopping mid-waveform doesn't click. */
const PREVIEW_FADE_SECONDS = 0.01;
/** Gives an instrument's last notes time to ring out before it stops. */
const INSTRUMENT_TAIL_SECONDS = 2;
/** Gives Web Audio time to start the first notes together. */
const INSTRUMENT_START_DELAY = 0.05;

export interface PreviewState {
    /** The sound's id, or the instrument's from `getInstrumentPreviewId`. */
    id: string;
    /** "loading" while the sound is fetched and decoded the first time. */
    status: "loading" | "playing";
}

/** Keeps an instrument's preview id apart from every sound's. */
export const getInstrumentPreviewId = (type: string) => `instrument:${type}`;

/** Whatever is sounding, and how to stop it. */
interface ActivePreview {
    stop: () => void;
}

type Listener = () => void;

/**
 * Plays one library sound or instrument at a time, apart from the song. It
 * goes straight to the speakers, like the metronome, so the transport, solo
 * and the master's fader and effects don't touch it.
 */
export class LibraryPreview {
    private buffers = new Map<string, Promise<AudioBuffer>>();
    private output: Tone.Volume | null = null;
    private active: ActivePreview | null = null;
    private state: PreviewState | null = null;
    /** Counts requests, so a sound still loading can't start after another. */
    private request = 0;
    private listeners = new Set<Listener>();

    /** Plays a sound from its start, replacing any preview already playing. */
    async play(soundId: string, loadFile: () => Promise<File>) {
        const request = ++this.request;

        this.stopActive();
        this.setState({ id: soundId, status: "loading" });

        try {
            // Straight from the click, which the browser needs to allow audio.
            const started = Tone.start();
            const buffer = await this.getBuffer(soundId, loadFile);

            await started;

            if (request !== this.request) {
                return;
            }

            const player = new Tone.Player(buffer).connect(this.getOutput());
            const active: ActivePreview = {
                stop: () => {
                    player.stop();
                    // Once the fade out has finished.
                    setTimeout(
                        () => player.dispose(),
                        PREVIEW_FADE_SECONDS * 1000 + 50
                    );
                },
            };

            player.fadeOut = PREVIEW_FADE_SECONDS;

            player.onstop = () => {
                // Only a sound that ended by itself, not one replaced or stopped.
                if (this.active === active) {
                    this.stopActive();
                    this.setState(null);
                }
            };
            this.active = active;
            player.start();
            this.setState({ id: soundId, status: "playing" });
        } catch (error) {
            if (request === this.request) {
                this.setState(null);
            }

            throw error;
        }
    }

    /**
     * Plays an instrument's preview notes with its default sound, replacing
     * any preview already playing.
     */
    async playInstrument(definition: InstrumentDefinition) {
        const request = ++this.request;
        const id = getInstrumentPreviewId(definition.type);

        this.stopActive();
        this.setState({ id, status: "loading" });

        try {
            // Straight from the click, which the browser needs to allow audio.
            await Tone.start();

            if (request !== this.request) {
                return;
            }

            const values = Object.fromEntries(
                Object.entries(definition.params).map(([key, spec]) => [
                    key,
                    spec.default,
                ])
            ) as EffectValues;
            const processor = definition.createProcessor(values);
            const fader = new Tone.Gain().connect(this.getOutput());
            const notes = definition.preview ?? DEFAULT_PREVIEW;
            const end = Math.max(
                ...notes.map(({ time, duration }) => time + duration)
            );
            let timer = 0;
            const active: ActivePreview = {
                stop: () => {
                    clearTimeout(timer);
                    fader.gain.rampTo(0, PREVIEW_FADE_SECONDS);
                    setTimeout(
                        () => {
                            processor.dispose();
                            fader.dispose();
                        },
                        PREVIEW_FADE_SECONDS * 1000 + 50
                    );
                },
            };

            processor.output.connect(fader);
            this.active = active;
            await processor.ready;

            if (this.active !== active) {
                return;
            }

            const startAt = Tone.now() + INSTRUMENT_START_DELAY;

            notes.forEach(({ note, time, duration, velocity = 0.8 }) =>
                processor.play(note, startAt + time, duration, velocity)
            );
            timer = window.setTimeout(
                () => {
                    if (this.active === active) {
                        this.stopActive();
                        this.setState(null);
                    }
                },
                (end + INSTRUMENT_TAIL_SECONDS) * 1000
            );
            this.setState({ id, status: "playing" });
        } catch (error) {
            if (request === this.request) {
                this.stopActive();
                this.setState(null);
            }

            throw error;
        }
    }

    stop = () => {
        this.request++;
        this.stopActive();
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

    private stopActive() {
        const active = this.active;

        this.active = null;
        active?.stop();
    }

    private setState(state: PreviewState | null) {
        this.state = state;
        this.listeners.forEach((listener) => listener());
    }
}
