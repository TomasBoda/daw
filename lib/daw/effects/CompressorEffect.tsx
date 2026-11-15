import { useRef } from "react";
import * as Tone from "tone";
import { useAnimationFrame } from "../../../hooks/useAnimationFrame";
import { formatDecibels, formatMilliseconds, formatRatio } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    EffectEditorProps,
    EffectProcessor,
    smoothTo,
} from "./effect";
import { createLevelTap, createReductionReader } from "./levelTap";

const params = {
    threshold: {
        label: "Threshold",
        min: -60,
        max: 0,
        default: -24,
        format: formatDecibels,
    },
    ratio: {
        label: "Ratio",
        min: 1,
        max: 20,
        default: 4,
        scale: "log" as const,
        format: formatRatio,
    },
    attack: {
        label: "Attack",
        min: 0.001,
        max: 0.5,
        default: 0.01,
        scale: "log" as const,
        format: formatMilliseconds,
    },
    release: {
        label: "Release",
        min: 0.01,
        max: 1,
        default: 0.25,
        scale: "log" as const,
        format: formatMilliseconds,
    },
    knee: {
        label: "Knee",
        min: 0,
        max: 40,
        default: 10,
        format: formatDecibels,
    },
    makeup: {
        label: "Makeup",
        min: 0,
        max: 24,
        default: 0,
        format: formatDecibels,
    },
};

type CompressorParam = keyof typeof params;

interface CompressorProcessor extends EffectProcessor<CompressorParam> {
    /** How far it is turning the sound down right now, in dB: 0 or below. */
    getReduction: () => number;
}

const METER_WIDTH = 192;
const METER_HEIGHT = 92;
/** The needle turns about a point below the meter, like a VU meter's. */
const PIVOT_X = METER_WIDTH / 2;
const PIVOT_Y = 128;
const SCALE_RADIUS = 100;
/** How far the needle swings either side of upright, in degrees. */
const NEEDLE_SWING = 42;
/** The reduction at the left end of the scale. */
const MAX_REDUCTION_DB = 30;
const LABELLED_MARKS = [0, 1, 3, 6, 10, 20, 30];
const SMALL_MARKS = [2, 4, 5, 8, 15, 25];

/**
 * The needle's angle from upright for a reduction in dB. It rests on the
 * right at 0 and swings left as the compressor cuts more. The first few dB
 * take the most room, as on a VU meter, since that is where it mostly works.
 */
const getNeedleAngle = (reduction: number) => {
    const share = Math.sqrt(
        Math.min(Math.max(-reduction, 0), MAX_REDUCTION_DB) / MAX_REDUCTION_DB
    );

    return NEEDLE_SWING - share * NEEDLE_SWING * 2;
};

/** A point `radius` from the pivot, `degrees` clockwise from upright. */
const getScalePoint = (degrees: number, radius: number) => {
    const radians = (degrees * Math.PI) / 180;

    return {
        x: PIVOT_X + radius * Math.sin(radians),
        y: PIVOT_Y - radius * Math.cos(radians),
    };
};

const SCALE_START = getScalePoint(-NEEDLE_SWING, SCALE_RADIUS);
const SCALE_END = getScalePoint(NEEDLE_SWING, SCALE_RADIUS);

interface ReductionMeterProps {
    /** Read every frame. Undefined until the effect's audio side exists. */
    getReduction: () => number | undefined;
}

/**
 * Shows how much the compressor is cutting, as Logic's does: one needle over
 * a scale in dB, resting on the right and swinging left. It moves the needle
 * in the DOM each frame rather than rendering.
 */
const ReductionMeter = ({ getReduction }: ReductionMeterProps) => {
    const needleRef = useRef<SVGLineElement>(null);
    const readoutRef = useRef<HTMLSpanElement>(null);

    useAnimationFrame(() => {
        const reduction = getReduction();

        if (
            reduction === undefined ||
            !needleRef.current ||
            !readoutRef.current
        ) {
            return;
        }

        const text = formatDecibels(Math.min(reduction, 0));

        needleRef.current.setAttribute(
            "transform",
            `rotate(${getNeedleAngle(reduction).toFixed(2)} ${PIVOT_X} ${PIVOT_Y})`
        );

        if (readoutRef.current.textContent !== text) {
            readoutRef.current.textContent = text;
        }
    });

    return (
        <div className="flex flex-col gap-1.5" style={{ width: METER_WIDTH }}>
            <div className="flex items-baseline justify-between">
                <span className="label-caps text-[9px] text-faint-foreground">
                    Reduction
                </span>
                <span
                    ref={readoutRef}
                    className="font-mono text-[10px] text-foreground/85"
                >
                    {formatDecibels(0)}
                </span>
            </div>

            <svg
                role="img"
                aria-label="Gain reduction"
                width={METER_WIDTH}
                height={METER_HEIGHT}
                className="rounded-md well"
            >
                <path
                    d={`M${SCALE_START.x} ${SCALE_START.y}A${SCALE_RADIUS} ${SCALE_RADIUS} 0 0 1 ${SCALE_END.x} ${SCALE_END.y}`}
                    fill="none"
                    className="stroke-white/14"
                />

                {[...LABELLED_MARKS, ...SMALL_MARKS].map((mark) => {
                    const angle = getNeedleAngle(-mark);
                    const isLabelled = LABELLED_MARKS.includes(mark);
                    const from = getScalePoint(angle, SCALE_RADIUS);
                    const to = getScalePoint(
                        angle,
                        SCALE_RADIUS + (isLabelled ? 6 : 3)
                    );
                    const label = getScalePoint(angle, SCALE_RADIUS + 14);

                    return (
                        <g key={mark}>
                            <line
                                x1={from.x}
                                y1={from.y}
                                x2={to.x}
                                y2={to.y}
                                className={
                                    isLabelled
                                        ? "stroke-white/40"
                                        : "stroke-white/18"
                                }
                            />
                            {isLabelled && (
                                <text
                                    x={label.x}
                                    y={label.y}
                                    textAnchor="middle"
                                    dominantBaseline="central"
                                    className="fill-faint-foreground font-mono text-[8px]"
                                >
                                    {mark}
                                </text>
                            )}
                        </g>
                    );
                })}

                <line
                    ref={needleRef}
                    x1={PIVOT_X}
                    y1={PIVOT_Y}
                    x2={PIVOT_X}
                    y2={PIVOT_Y - SCALE_RADIUS + 3}
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    className="stroke-foreground"
                    transform={`rotate(${getNeedleAngle(0)} ${PIVOT_X} ${PIVOT_Y})`}
                />
            </svg>
        </div>
    );
};

/** The reduction meter over two rows of knobs: the curve, then timing and makeup. */
const CompressorEditor = ({
    knobs,
    getProcessor,
}: EffectEditorProps<CompressorParam, CompressorProcessor>) => (
    <div className="flex flex-col items-center gap-5">
        <ReductionMeter getReduction={() => getProcessor()?.getReduction()} />

        <div className="grid grid-cols-3 gap-3">
            {knobs.threshold}
            {knobs.ratio}
            {knobs.knee}
            {knobs.attack}
            {knobs.release}
            {knobs.makeup}
        </div>
    </div>
);

export const CompressorEffect = defineEffect({
    type: "compressor",
    name: "Compressor",
    category: "dynamics",
    params,
    createProcessor: (values): CompressorProcessor => {
        const compressor = new Tone.Compressor({
            threshold: values.threshold,
            ratio: values.ratio,
            knee: values.knee,
            attack: values.attack,
            release: values.release,
        });

        const makeup = new Tone.Gain(Tone.dbToGain(values.makeup));
        // Only to tell when nothing is playing. Off the compressor, as the
        // engine disconnects the last node when it rewires the chain.
        const level = createLevelTap(compressor);

        const processor = createSerialProcessor<CompressorParam>(
            [compressor, makeup],
            (next) => {
                smoothTo(compressor.threshold, next.threshold);
                smoothTo(compressor.ratio, next.ratio);
                smoothTo(compressor.knee, next.knee);
                smoothTo(compressor.attack, next.attack);
                smoothTo(compressor.release, next.release);
                smoothTo(makeup.gain, Tone.dbToGain(next.makeup));
            }
        );

        return {
            ...processor,
            getReduction: createReductionReader(compressor, level.isSilent),
            dispose: () => {
                processor.dispose();
                level.dispose();
            },
        };
    },
    Editor: CompressorEditor,
});
