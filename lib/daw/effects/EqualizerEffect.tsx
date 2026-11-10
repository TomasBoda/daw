import { ReactNode, useEffect, useMemo, useRef } from "react";
import * as Tone from "tone";
import { formatDecibels, formatHertz, formatNumber } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    EffectEditorProps,
    EffectProcessor,
    EffectValues,
    smoothTo,
} from "./effect";

const gainParam = (label: string) => ({
    label,
    min: -24,
    max: 24,
    default: 0,
    format: formatDecibels,
});

const frequencyParam = (
    label: string,
    min: number,
    max: number,
    defaultValue: number
) => ({
    label,
    min,
    max,
    default: defaultValue,
    scale: "log" as const,
    format: formatHertz,
});

const params = {
    lowFrequency: frequencyParam("Freq", 20, 1000, 100),
    lowGain: gainParam("Gain"),
    midFrequency: frequencyParam("Freq", 200, 8000, 1000),
    midGain: gainParam("Gain"),
    midQ: {
        label: "Q",
        min: 0.1,
        max: 10,
        default: 1,
        scale: "log" as const,
        format: formatNumber,
    },
    highFrequency: frequencyParam("Freq", 1000, 20000, 8000),
    highGain: gainParam("Gain"),
};

type EqualizerParam = keyof typeof params;
type EqualizerValues = EffectValues<EqualizerParam>;

interface EqualizerProcessor extends EffectProcessor<EqualizerParam> {
    /** The current level in dB of each frequency bin, after the EQ. */
    getSpectrum: () => Float32Array;
}

const SPECTRUM_BINS = 2048;
const SPECTRUM_SMOOTHING = 0.8;
const SPECTRUM_FLOOR_DB = -100;
const SPECTRUM_CEILING_DB = -10;

const CURVE_WIDTH = 416;
/** Low enough for the editor to fit `EFFECT_BODY_HEIGHT`. */
const CURVE_HEIGHT = 80;
const CURVE_RANGE_DB = 30;
const CURVE_MIN_HZ = 20;
const CURVE_MAX_HZ = 20000;
const CURVE_POINTS = 208;
const GRID_FREQUENCIES = [100, 1000, 10000];

const curveFrequencies = Float32Array.from(
    { length: CURVE_POINTS },
    (_, index) =>
        CURVE_MIN_HZ *
        (CURVE_MAX_HZ / CURVE_MIN_HZ) ** (index / (CURVE_POINTS - 1))
);

const frequencyToX = (frequency: number) =>
    (Math.log(frequency / CURVE_MIN_HZ) /
        Math.log(CURVE_MAX_HZ / CURVE_MIN_HZ)) *
    CURVE_WIDTH;

let analysisContext: OfflineAudioContext | null = null;

/** Sums the real response of the three filters, as an SVG line. */
const createCurvePath = (values: EqualizerValues) => {
    analysisContext ??= new OfflineAudioContext(1, 1, 44100);

    const bands: [BiquadFilterType, number, number, number][] = [
        ["lowshelf", values.lowFrequency, values.lowGain, 1],
        ["peaking", values.midFrequency, values.midGain, values.midQ],
        ["highshelf", values.highFrequency, values.highGain, 1],
    ];
    const totalDb = new Float32Array(CURVE_POINTS);
    const magnitude = new Float32Array(CURVE_POINTS);
    const phase = new Float32Array(CURVE_POINTS);

    for (const [type, frequency, gain, q] of bands) {
        const filter = analysisContext.createBiquadFilter();

        filter.type = type;
        filter.frequency.value = frequency;
        filter.gain.value = gain;
        filter.Q.value = q;
        filter.getFrequencyResponse(curveFrequencies, magnitude, phase);
        magnitude.forEach((value, index) => {
            totalDb[index] += 20 * Math.log10(value);
        });
    }

    const points = Array.from(totalDb, (db, index) => {
        const x = frequencyToX(curveFrequencies[index]);
        const y = CURVE_HEIGHT / 2 - (db / CURVE_RANGE_DB) * (CURVE_HEIGHT / 2);

        return `${x.toFixed(1)} ${y.toFixed(1)}`;
    });

    return `M${points.join("L")}`;
};

/** Reads a column of the graph, which spans under one bin at low frequencies. */
const getSpectrumLevel = (
    spectrum: Float32Array,
    firstBin: number,
    endBin: number
) => {
    if (endBin - firstBin <= 1) {
        const lowerBin = Math.floor(firstBin);

        return (
            spectrum[lowerBin] +
            (spectrum[lowerBin + 1] - spectrum[lowerBin]) *
                (firstBin - lowerBin)
        );
    }

    let level = -Infinity;

    for (let bin = Math.floor(firstBin); bin < endBin; bin++) {
        level = Math.max(level, spectrum[bin]);
    }

    return level;
};

/** Draws the analyser's output as a filled area on the same axis as the curve. */
const createSpectrumPath = (spectrum: Float32Array) => {
    const hertzPerBin = Tone.getContext().sampleRate / 2 / spectrum.length;
    const points = Array.from(curveFrequencies, (frequency, index) => {
        const level = getSpectrumLevel(
            spectrum,
            frequency / hertzPerBin,
            (curveFrequencies[index + 1] ?? frequency) / hertzPerBin
        );
        // Silence reads as -Infinity, which can come out of the sum as NaN.
        const height = Number.isFinite(level)
            ? Math.min(
                  Math.max(
                      (level - SPECTRUM_FLOOR_DB) /
                          (SPECTRUM_CEILING_DB - SPECTRUM_FLOOR_DB),
                      0
                  ),
                  1
              )
            : 0;
        const y = CURVE_HEIGHT * (1 - height);

        return `${frequencyToX(frequency).toFixed(1)} ${y.toFixed(1)}`;
    });

    return `M0 ${CURVE_HEIGHT}L${points.join("L")}L${CURVE_WIDTH} ${CURVE_HEIGHT}Z`;
};

interface BandProps {
    title: string;
    children: ReactNode;
}

const Band = ({ title, children }: BandProps) => (
    <div className="flex flex-col items-center gap-1.5">
        <span className="text-[9px] font-semibold tracking-[0.16em] text-faint-foreground uppercase">
            {title}
        </span>
        <div className="flex gap-1">{children}</div>
    </div>
);

const EqualizerEditor = ({
    values,
    knobs,
    getProcessor,
}: EffectEditorProps<EqualizerParam, EqualizerProcessor>) => {
    const curvePath = useMemo(() => createCurvePath(values), [values]);
    const spectrumRef = useRef<SVGPathElement>(null);

    // Updates the path directly, to avoid a React render on every frame.
    useEffect(() => {
        let frame = 0;

        const draw = () => {
            const processor = getProcessor();

            if (processor && spectrumRef.current) {
                spectrumRef.current.setAttribute(
                    "d",
                    createSpectrumPath(processor.getSpectrum())
                );
            }

            frame = requestAnimationFrame(draw);
        };

        frame = requestAnimationFrame(draw);

        return () => cancelAnimationFrame(frame);
    }, [getProcessor]);

    return (
        <div className="flex flex-col gap-3">
            <svg
                aria-hidden
                width={CURVE_WIDTH}
                height={CURVE_HEIGHT}
                className="rounded-md bg-display shadow-[inset_0_1px_3px_oklch(0_0_0/0.5)] ring-1 ring-white/6"
            >
                <line
                    x1={0}
                    x2={CURVE_WIDTH}
                    y1={CURVE_HEIGHT / 2}
                    y2={CURVE_HEIGHT / 2}
                    className="stroke-white/6"
                />

                {GRID_FREQUENCIES.map((frequency) => (
                    <line
                        key={frequency}
                        x1={frequencyToX(frequency)}
                        x2={frequencyToX(frequency)}
                        y1={0}
                        y2={CURVE_HEIGHT}
                        className="stroke-white/6"
                    />
                ))}

                <path ref={spectrumRef} className="fill-primary/18" />

                <path
                    d={curvePath}
                    fill="none"
                    strokeWidth={2}
                    className="stroke-primary drop-shadow-[0_0_4px_var(--primary)]"
                />
            </svg>

            <div className="flex justify-between">
                <Band title="Low">
                    {knobs.lowFrequency}
                    {knobs.lowGain}
                </Band>

                <Band title="Mid">
                    {knobs.midFrequency}
                    {knobs.midGain}
                    {knobs.midQ}
                </Band>

                <Band title="High">
                    {knobs.highFrequency}
                    {knobs.highGain}
                </Band>
            </div>
        </div>
    );
};

export const EqualizerEffect = defineEffect({
    type: "equalizer",
    name: "Equalizer",
    params,
    createProcessor: (values): EqualizerProcessor => {
        const low = new Tone.Filter({
            type: "lowshelf",
            frequency: values.lowFrequency,
            gain: values.lowGain,
        });

        const mid = new Tone.Filter({
            type: "peaking",
            frequency: values.midFrequency,
            gain: values.midGain,
            Q: values.midQ,
        });

        const high = new Tone.Filter({
            type: "highshelf",
            frequency: values.highFrequency,
            gain: values.highGain,
        });

        // The engine disconnects a processor's output when it rewires a chain,
        // so the analyser taps the filters rather than that final node.
        const output = new Tone.Gain();
        const mono = new Tone.Mono();
        const analyser = new Tone.Analyser({
            type: "fft",
            size: SPECTRUM_BINS,
            smoothing: SPECTRUM_SMOOTHING,
        });

        high.connect(mono);
        mono.connect(analyser);

        const processor = createSerialProcessor<EqualizerParam>(
            [low, mid, high, output],
            (next) => {
                smoothTo(low.frequency, next.lowFrequency);
                smoothTo(low.gain, next.lowGain);
                smoothTo(mid.frequency, next.midFrequency);
                smoothTo(mid.gain, next.midGain);
                smoothTo(mid.Q, next.midQ);
                smoothTo(high.frequency, next.highFrequency);
                smoothTo(high.gain, next.highGain);
            }
        );

        return {
            ...processor,
            getSpectrum: () => analyser.getValue() as Float32Array,
            dispose: () => {
                processor.dispose();
                mono.dispose();
                analyser.dispose();
            },
        };
    },
    Editor: EqualizerEditor,
});
