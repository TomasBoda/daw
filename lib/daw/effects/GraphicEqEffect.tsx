import {
    KeyboardEvent,
    PointerEvent,
    ReactNode,
    useCallback,
    useMemo,
    useRef,
} from "react";
import * as Tone from "tone";
import { FINE_DRAG_FACTOR } from "../../constants";
import { formatDecibels, formatHertz, formatNumber } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    EffectEditorProps,
    EffectParamSpec,
    EffectProcessor,
    EffectValues,
    smoothTo,
} from "./effect";
import {
    createEqSpectra,
    EQ_MAX_GAIN_DB,
    EqGraph,
    type EqSpectra,
    type EqScale,
    type EqBand,
} from "./EqGraph";

/** Where each band's point starts, spread across the spectrum. */
const DEFAULT_FREQUENCIES = [80, 250, 800, 2500, 6000, 12000];
const BAND_NUMBERS = DEFAULT_FREQUENCIES.map((_, index) => index + 1);

const MIN_FREQUENCY = 20;
const MAX_FREQUENCY = 20000;
const MIN_GAIN = -EQ_MAX_GAIN_DB;
const MAX_GAIN = EQ_MAX_GAIN_DB;
/** How far the arrow keys move a point, in the graph's pixels. */
const KEYBOARD_STEP_PIXELS = 2;

const frequencyParam = (band: number) => `frequency${band}`;
const gainParam = (band: number) => `gain${band}`;
const qParam = (band: number) => `q${band}`;

const params: Record<string, EffectParamSpec> = Object.fromEntries(
    BAND_NUMBERS.flatMap((band) => [
        [
            frequencyParam(band),
            {
                label: `Freq ${band}`,
                min: MIN_FREQUENCY,
                max: MAX_FREQUENCY,
                default: DEFAULT_FREQUENCIES[band - 1],
                scale: "log",
                format: formatHertz,
            },
        ],
        [
            gainParam(band),
            {
                label: `Gain ${band}`,
                min: MIN_GAIN,
                max: MAX_GAIN,
                default: 0,
                format: formatDecibels,
            },
        ],
        [
            qParam(band),
            {
                // Names the band, as the knob is all that sits under it.
                label: `Q ${band}`,
                min: 0.1,
                max: 10,
                default: 1,
                scale: "log",
                format: formatNumber,
            },
        ],
    ])
);

interface GraphicEqProcessor extends EffectProcessor {
    /** The sound going into the EQ and coming out, for the graph. */
    getSpectra: () => EqSpectra;
}

const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), max);

interface BandPointProps {
    band: number;
    scale: EqScale;
    frequency: number;
    gain: number;
    /** Called with unrounded values, so a slow drag still moves smoothly. */
    onMove: (frequency: number, gain: number) => void;
    onReset: () => void;
}

/**
 * A band's handle on the graph: drag sideways for frequency and up or down for
 * gain, Shift for fine control, double-click to reset. Arrow keys move it too.
 */
const BandPoint = ({
    band,
    scale,
    frequency,
    gain,
    onMove,
    onReset,
}: BandPointProps) => {
    // Where the point is in the graph's pixels, kept between moves so a drag
    // carries on smoothly from the unrounded position.
    const drag = useRef({ x: 0, y: 0, clientX: 0, clientY: 0 });
    const x = scale.frequencyToX(frequency);
    const y = scale.gainToY(gain);

    const moveTo = (nextX: number, nextY: number) => {
        const nextFrequency = clamp(
            scale.xToFrequency(nextX),
            MIN_FREQUENCY,
            MAX_FREQUENCY
        );
        const nextGain = clamp(scale.yToGain(nextY), MIN_GAIN, MAX_GAIN);

        onMove(nextFrequency, nextGain);

        return {
            x: scale.frequencyToX(nextFrequency),
            y: scale.gainToY(nextGain),
        };
    };

    const handlePointerDown = (event: PointerEvent<SVGGElement>) => {
        if (event.button !== 0) {
            return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x, y, clientX: event.clientX, clientY: event.clientY };
    };

    const handlePointerMove = (event: PointerEvent<SVGGElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        const speed = event.shiftKey ? FINE_DRAG_FACTOR : 1;
        const moved = moveTo(
            drag.current.x + (event.clientX - drag.current.clientX) * speed,
            drag.current.y + (event.clientY - drag.current.clientY) * speed
        );

        drag.current = {
            ...moved,
            clientX: event.clientX,
            clientY: event.clientY,
        };
    };

    const handleKeyDown = (event: KeyboardEvent<SVGGElement>) => {
        const step = {
            ArrowLeft: [-KEYBOARD_STEP_PIXELS, 0],
            ArrowRight: [KEYBOARD_STEP_PIXELS, 0],
            ArrowUp: [0, -KEYBOARD_STEP_PIXELS],
            ArrowDown: [0, KEYBOARD_STEP_PIXELS],
        }[event.key];

        if (step) {
            event.preventDefault();
            moveTo(x + step[0], y + step[1]);
        }
    };

    return (
        <g
            role="slider"
            tabIndex={0}
            aria-label={`Band ${band}`}
            aria-valuemin={MIN_GAIN}
            aria-valuemax={MAX_GAIN}
            aria-valuenow={gain}
            aria-valuetext={`${formatHertz(frequency)}, ${formatDecibels(gain)}`}
            transform={`translate(${x} ${y})`}
            className="group cursor-grab touch-none outline-none active:cursor-grabbing"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onDoubleClick={onReset}
            onKeyDown={handleKeyDown}
        >
            <title>{`Band ${band}: drag to set frequency and gain. Shift for fine control, double-click to reset.`}</title>
            {/* Larger than the dot, so it's easy to grab. */}
            <circle r={12} fill="transparent" />
            <circle
                r={8}
                strokeWidth={1.5}
                className="fill-display stroke-foreground transition-colors group-hover:fill-accent group-active:fill-foreground"
            />
            <text
                textAnchor="middle"
                dominantBaseline="central"
                className="pointer-events-none fill-foreground font-mono text-[9px] font-medium group-active:fill-display"
            >
                {band}
            </text>
        </g>
    );
};

interface BandColumnProps {
    frequency: number;
    gain: number;
    /** The band's Q knob. */
    children: ReactNode;
}

/** A band's readouts and Q knob, under the graph like Logic's Channel EQ. */
const BandColumn = ({ frequency, gain, children }: BandColumnProps) => (
    <div className="flex w-14 flex-col items-center gap-1">
        <div className="flex flex-col items-center gap-0.5 font-mono text-[9px] leading-none whitespace-nowrap">
            <span className="text-muted-foreground">
                {formatHertz(frequency)}
            </span>
            <span className="text-foreground/90">{formatDecibels(gain)}</span>
        </div>
        {children}
    </div>
);

const roundFrequency = (frequency: number) => Number(frequency.toPrecision(4));
const roundGain = (gain: number) => Math.round(gain * 10) / 10;

const GraphicEqEditor = ({
    values,
    knobs,
    setValue,
    getProcessor,
}: EffectEditorProps<string, GraphicEqProcessor>) => {
    const bands = useMemo<EqBand[]>(
        () =>
            BAND_NUMBERS.map((band) => ({
                type: "peaking",
                frequency: values[frequencyParam(band)],
                gain: values[gainParam(band)],
                q: values[qParam(band)],
            })),
        [values]
    );
    const getSpectra = useCallback(
        () => getProcessor()?.getSpectra(),
        [getProcessor]
    );

    return (
        // Stretches to the body's height, so the graph takes what the knobs
        // below leave.
        <div className="flex flex-col gap-2 self-stretch">
            <EqGraph bands={bands} getSpectra={getSpectra}>
                {(scale) =>
                    BAND_NUMBERS.map((band) => (
                        <BandPoint
                            key={band}
                            band={band}
                            scale={scale}
                            frequency={values[frequencyParam(band)]}
                            gain={values[gainParam(band)]}
                            onMove={(frequency, gain) => {
                                setValue(
                                    frequencyParam(band),
                                    roundFrequency(frequency)
                                );
                                setValue(gainParam(band), roundGain(gain));
                            }}
                            onReset={() => {
                                setValue(
                                    frequencyParam(band),
                                    params[frequencyParam(band)].default
                                );
                                setValue(gainParam(band), 0);
                            }}
                        />
                    ))
                }
            </EqGraph>

            <div className="flex justify-between">
                {BAND_NUMBERS.map((band) => (
                    <BandColumn
                        key={band}
                        frequency={values[frequencyParam(band)]}
                        gain={values[gainParam(band)]}
                    >
                        {knobs[qParam(band)]}
                    </BandColumn>
                ))}
            </div>
        </div>
    );
};

const getBandValues = (values: EffectValues, band: number) => ({
    frequency: values[frequencyParam(band)],
    gain: values[gainParam(band)],
    Q: values[qParam(band)],
});

export const GraphicEqEffect = defineEffect({
    type: "graphic-eq",
    name: "Graphic EQ",
    category: "eq",
    params,
    createProcessor: (values): GraphicEqProcessor => {
        const filters = BAND_NUMBERS.map(
            (band) =>
                new Tone.BiquadFilter({
                    type: "peaking",
                    ...getBandValues(values, band),
                })
        );
        const output = new Tone.Gain();
        // Where the sound arrives, for the graph's spectrum of it.
        const input = new Tone.Gain();
        const spectra = createEqSpectra(input, filters[filters.length - 1]);

        const processor = createSerialProcessor(
            [input, ...filters, output],
            (next) => {
                filters.forEach((filter, index) => {
                    const band = getBandValues(next, index + 1);

                    smoothTo(filter.frequency, band.frequency);
                    smoothTo(filter.gain, band.gain);
                    smoothTo(filter.Q, band.Q);
                });
            }
        );

        return {
            ...processor,
            getSpectra: spectra.getSpectra,
            dispose: () => {
                processor.dispose();
                spectra.dispose();
            },
        };
    },
    Editor: GraphicEqEditor,
});
