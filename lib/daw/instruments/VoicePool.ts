import * as Tone from "tone";

/** The parts of a Tone synth voice, such as `Tone.Synth`, the pool uses. */
interface PoolVoice {
    triggerAttack(frequency: number, time: number, velocity: number): unknown;
    triggerRelease(time: number): unknown;
    set(options: object): unknown;
    connect(destination: Tone.InputNode): unknown;
    dispose(): unknown;
}

interface VoiceSlot<V extends PoolVoice> {
    voice: V;
    /** Every envelope the voice has, so scheduled notes can be cancelled. */
    envelopes: Tone.Envelope[];
    /** When the voice is free again, its last release included. */
    busyUntil: number;
    /** The note held by `noteOn`, until its `noteOff`. */
    heldPitch: number | null;
}

/** Most voices a pool plays at once. Past it, the oldest note is cut. */
const MAX_VOICES = 24;

const ENVELOPE_KEYS = ["envelope", "filterEnvelope", "modulationEnvelope"];

type PlainObject = Record<string, unknown>;

const isPlainObject = (value: unknown): value is PlainObject =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/** Merges `update` into `base`, as Tone's `set` does with nested options. */
const mergeOptions = (base: PlainObject, update: PlainObject): PlainObject =>
    Object.fromEntries(
        [...new Set([...Object.keys(base), ...Object.keys(update)])].map(
            (key) => {
                const from = base[key];
                const to = update[key];

                return [
                    key,
                    isPlainObject(from) && isPlainObject(to)
                        ? mergeOptions(from, to)
                        : to === undefined
                          ? from
                          : to,
                ];
            }
        )
    );

/**
 * Plays notes on a pool of monophonic Tone voices. It replaces
 * `Tone.PolySynth`, which holds future notes back on a timer and starts them
 * late when the context has no lookahead, as here, and can't take them back.
 * The pool schedules every note on its voice straight away, at its exact
 * time, and remembers which voice has what, so `silence` can cancel notes
 * that haven't started yet.
 */
export class VoicePool<O extends object, V extends PoolVoice = PoolVoice> {
    readonly output: Tone.Volume;
    private slots: VoiceSlot<V>[] = [];
    private options: O;

    /** `Voice` is a Tone synth class, such as `Tone.Synth`. */
    constructor(
        private Voice: new (options: O) => V,
        // Typed by the voice class, so the options are checked against it.
        options: NoInfer<O>,
        volume: number
    ) {
        this.options = options;
        this.output = new Tone.Volume(volume);
    }

    /** Plays a whole note. Times are audio context times, in seconds. */
    play(pitch: number, time: number, duration: number, velocity: number) {
        const slot = this.allocate(time);

        slot.voice.triggerAttack(toFrequency(pitch), time, velocity);
        slot.voice.triggerRelease(time + duration);
        slot.busyUntil = time + duration + this.getRelease(slot);
        slot.heldPitch = null;
    }

    /** Starts a note that sounds until `noteOff`. */
    noteOn(pitch: number, time: number, velocity: number) {
        this.noteOff(pitch, time);

        const slot = this.allocate(time);

        slot.voice.triggerAttack(toFrequency(pitch), time, velocity);
        slot.busyUntil = Infinity;
        slot.heldPitch = pitch;
    }

    noteOff(pitch: number, time: number) {
        for (const slot of this.slots) {
            if (slot.heldPitch === pitch) {
                slot.voice.triggerRelease(time);
                slot.busyUntil = time + this.getRelease(slot);
                slot.heldPitch = null;
            }
        }
    }

    /**
     * Cancels every note due after `time` and lets the ones sounding go into
     * their release, as a Stop does.
     */
    silence(time: number) {
        for (const slot of this.slots) {
            if (slot.busyUntil <= time) {
                continue;
            }

            slot.envelopes.forEach((envelope) => envelope.cancel(time));
            slot.voice.triggerRelease(time);
            slot.busyUntil = time + this.getRelease(slot);
            slot.heldPitch = null;
        }
    }

    /** Changes every voice, and the ones made later. */
    set(options: Partial<O> | PlainObject) {
        this.options = mergeOptions(
            this.options as PlainObject,
            options as PlainObject
        ) as O;
        this.slots.forEach(({ voice }) => voice.set(options));
    }

    dispose() {
        this.slots.forEach(({ voice }) => voice.dispose());
        this.output.dispose();
    }

    /**
     * A voice free at `time`, a new one, or else the one that frees soonest,
     * cut short.
     */
    private allocate(time: number) {
        const free = this.slots.find(({ busyUntil }) => busyUntil <= time);

        if (free) {
            return free;
        }

        if (this.slots.length < MAX_VOICES) {
            const voice = new this.Voice(this.options);

            voice.connect(this.output);

            const slot: VoiceSlot<V> = {
                voice,
                envelopes: ENVELOPE_KEYS.flatMap((key) => {
                    const envelope = (voice as unknown as PlainObject)[key];

                    return envelope instanceof Tone.Envelope ? [envelope] : [];
                }),
                busyUntil: 0,
                heldPitch: null,
            };

            this.slots.push(slot);

            return slot;
        }

        const stolen = this.slots.reduce((soonest, slot) =>
            slot.busyUntil < soonest.busyUntil ? slot : soonest
        );

        stolen.envelopes.forEach((envelope) => envelope.cancel(time));

        return stolen;
    }

    /** The longest of the voice's envelope releases, in seconds. */
    private getRelease({ envelopes }: VoiceSlot<V>) {
        return Math.max(
            0,
            ...envelopes.map((envelope) =>
                Tone.Time(envelope.release).toSeconds()
            )
        );
    }
}

const toFrequency = (pitch: number) =>
    Tone.Frequency(pitch, "midi").toFrequency();
