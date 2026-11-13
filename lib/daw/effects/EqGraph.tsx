import {
    ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import * as Tone from "tone";

const SPECTRUM_BINS = 2048;
const SPECTRUM_SMOOTHING = 0.8;
const SPECTRUM_FLOOR_DB = -100;
const SPECTRUM_CEILING_DB = -10;

/**
 * The most a band of either EQ boosts or cuts. Kept this small so the graph,
 * which has to show the whole range, also shows a change of a dB or two.
 */
export const EQ_MAX_GAIN_DB = 12;

const GRAPH_WIDTH = 560;
/**
 * The gain at the top edge, and its negative at the bottom: a little past a
 * band's limit, so a point dragged all the way stays whole.
 */
const GRAPH_RANGE_DB = EQ_MAX_GAIN_DB + 3;
/** The gains the graph draws a line for and names. */
const GRID_GAINS = [12, 6, 0, -6, -12];
const GRAPH_MIN_HZ = 20;
const GRAPH_MAX_HZ = 20000;
const CURVE_POINTS = 280;
const GRID_FREQUENCIES = [100, 1000, 10000];

/** One filter whose response the graph draws. */
export interface EqBand {
    type: BiquadFilterType;
    frequency: number;
    gain: number;
    q: number;
}

const curveFrequencies = Float32Array.from(
    { length: CURVE_POINTS },
    (_, index) =>
        GRAPH_MIN_HZ *
        (GRAPH_MAX_HZ / GRAPH_MIN_HZ) ** (index / (CURVE_POINTS - 1))
);

const frequencyToX = (frequency: number) =>
    (Math.log(frequency / GRAPH_MIN_HZ) /
        Math.log(GRAPH_MAX_HZ / GRAPH_MIN_HZ)) *
    GRAPH_WIDTH;

const xToFrequency = (x: number) =>
    GRAPH_MIN_HZ * (GRAPH_MAX_HZ / GRAPH_MIN_HZ) ** (x / GRAPH_WIDTH);

/** Converts between frequency and gain and the graph's pixels. */
export interface EqScale {
    height: number;
    frequencyToX: (frequency: number) => number;
    xToFrequency: (x: number) => number;
    gainToY: (gain: number) => number;
    yToGain: (y: number) => number;
}

/** The graph is as tall as its editor leaves room for, so gain scales with it. */
const createScale = (height: number): EqScale => ({
    height,
    frequencyToX,
    xToFrequency,
    gainToY: (gain) => height / 2 - (gain / GRAPH_RANGE_DB) * (height / 2),
    yToGain: (y) => ((height / 2 - y) / (height / 2)) * GRAPH_RANGE_DB,
});

let analysisContext: OfflineAudioContext | null = null;

/** Sums the real response of the filters, as an SVG line. */
const createResponsePath = (bands: EqBand[], { gainToY }: EqScale) => {
    analysisContext ??= new OfflineAudioContext(1, 1, 44100);

    const totalDb = new Float32Array(CURVE_POINTS);
    const magnitude = new Float32Array(CURVE_POINTS);
    const phase = new Float32Array(CURVE_POINTS);

    for (const { type, frequency, gain, q } of bands) {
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

        return `${x.toFixed(1)} ${gainToY(db).toFixed(1)}`;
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
const createSpectrumPath = (spectrum: Float32Array, height: number) => {
    const hertzPerBin = Tone.getContext().sampleRate / 2 / spectrum.length;
    const points = Array.from(curveFrequencies, (frequency, index) => {
        const level = getSpectrumLevel(
            spectrum,
            frequency / hertzPerBin,
            (curveFrequencies[index + 1] ?? frequency) / hertzPerBin
        );
        // Silence reads as -Infinity, which can come out of the sum as NaN.
        const share = Number.isFinite(level)
            ? Math.min(
                  Math.max(
                      (level - SPECTRUM_FLOOR_DB) /
                          (SPECTRUM_CEILING_DB - SPECTRUM_FLOOR_DB),
                      0
                  ),
                  1
              )
            : 0;
        const y = height * (1 - share);

        return `${frequencyToX(frequency).toFixed(1)} ${y.toFixed(1)}`;
    });

    return `M0 ${height}L${points.join("L")}L${GRAPH_WIDTH} ${height}Z`;
};

/**
 * Analyses what `source` outputs, for the graph's spectrum. The engine
 * disconnects a processor's output when it rewires a chain, so pass the last
 * filter rather than that final node.
 */
export const createSpectrumAnalyser = (source: Tone.ToneAudioNode) => {
    const mono = new Tone.Mono();
    const analyser = new Tone.Analyser({
        type: "fft",
        size: SPECTRUM_BINS,
        smoothing: SPECTRUM_SMOOTHING,
    });

    source.connect(mono);
    mono.connect(analyser);

    return {
        /** The current level in dB of each frequency bin. */
        getSpectrum: () => analyser.getValue() as Float32Array,
        dispose: () => {
            mono.dispose();
            analyser.dispose();
        },
    };
};

interface EqGraphProps {
    /** Memoise these, as the curve is recalculated when they change. */
    bands: EqBand[];
    /** Undefined until the effect's audio side exists. */
    getSpectrum: () => Float32Array | undefined;
    /** Draws over the curve, in the graph's own pixels. */
    children?: (scale: EqScale) => ReactNode;
}

/**
 * The EQ display: the summed response over the live spectrum. It fills the
 * height its editor leaves, so put it in a flex column above the knobs.
 */
export const EqGraph = ({ bands, getSpectrum, children }: EqGraphProps) => {
    const spectrumRef = useRef<SVGPathElement>(null);
    // Zero until the container mounts and is measured, before the first paint.
    const [height, setHeight] = useState(0);
    const scale = useMemo(() => createScale(height), [height]);
    const curvePath = useMemo(
        () => createResponsePath(bands, scale),
        [bands, scale]
    );

    // Measures straight away as well as on resize, as a hidden page never
    // runs the observer until it is shown.
    const measureRef = useCallback((container: HTMLDivElement | null) => {
        if (!container) {
            return;
        }

        const measure = () => setHeight(container.clientHeight);
        const observer = new ResizeObserver(measure);

        measure();
        observer.observe(container);

        return () => observer.disconnect();
    }, []);

    // Updates the path directly, to avoid a React render on every frame.
    useEffect(() => {
        let frame = 0;

        const draw = () => {
            const spectrum = getSpectrum();

            if (spectrum && spectrumRef.current) {
                spectrumRef.current.setAttribute(
                    "d",
                    createSpectrumPath(spectrum, height)
                );
            }

            frame = requestAnimationFrame(draw);
        };

        frame = requestAnimationFrame(draw);

        return () => cancelAnimationFrame(frame);
    }, [getSpectrum, height]);

    return (
        <div
            ref={measureRef}
            className="relative min-h-0 flex-1 overflow-hidden rounded-md well"
            style={{ width: GRAPH_WIDTH }}
        >
            {height > 0 && (
                <svg
                    aria-hidden={children ? undefined : true}
                    width={GRAPH_WIDTH}
                    height={height}
                    className="absolute inset-0"
                >
                    {GRID_GAINS.map((gain) => (
                        <g key={gain}>
                            <line
                                x1={0}
                                x2={GRAPH_WIDTH}
                                y1={scale.gainToY(gain)}
                                y2={scale.gainToY(gain)}
                                className={
                                    gain === 0
                                        ? "stroke-white/10"
                                        : "stroke-white/5"
                                }
                            />
                            {/* At the right, where the spectrum is thinnest. */}
                            <text
                                x={GRAPH_WIDTH - 5}
                                y={scale.gainToY(gain) - 5}
                                textAnchor="end"
                                className="fill-faint-foreground font-mono text-[8px]"
                            >
                                {gain > 0 ? `+${gain}` : gain}
                            </text>
                        </g>
                    ))}

                    {GRID_FREQUENCIES.map((frequency) => (
                        <line
                            key={frequency}
                            x1={frequencyToX(frequency)}
                            x2={frequencyToX(frequency)}
                            y1={0}
                            y2={height}
                            className="stroke-white/6"
                        />
                    ))}

                    <path ref={spectrumRef} className="fill-white/12" />

                    <path
                        d={curvePath}
                        fill="none"
                        strokeWidth={1.75}
                        strokeLinejoin="round"
                        className="pointer-events-none stroke-foreground"
                    />

                    {children?.(scale)}
                </svg>
            )}
        </div>
    );
};
