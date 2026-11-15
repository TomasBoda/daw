import { useRef } from "react";
import * as Tone from "tone";
import { useAnimationFrame } from "../../../hooks/useAnimationFrame";
import { MAX_VOLUME_DB, MIN_VOLUME_DB } from "../../constants";
import { cn } from "../../utils";
import { formatDecibels, formatMilliseconds, formatVolume } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    EffectEditorProps,
    EffectProcessor,
    smoothTo,
} from "./effect";
import { createLevelTap, createReductionReader } from "./levelTap";

const MAX_GAIN_DB = 24;
const MIN_CEILING_DB = -12;

/**
 * As Logic's Limiter works: Gain makes the sound louder, and whatever would
 * then pass full scale is held back, so only Gain decides how hard it limits.
 * Ceiling then sets the level that full scale comes out at, which nothing
 * crosses: -0.1 dB on a master keeps the mix just under 0 dB.
 */
const params = {
    gain: {
        label: "Gain",
        min: 0,
        max: MAX_GAIN_DB,
        default: 0,
        format: formatDecibels,
    },
    release: {
        label: "Release",
        min: 0.01,
        max: 1,
        default: 0.1,
        scale: "log" as const,
        format: formatMilliseconds,
    },
    ceiling: {
        label: "Ceiling",
        min: MIN_CEILING_DB,
        max: 0,
        default: -0.1,
        format: formatDecibels,
    },
};

const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), max);

/**
 * The limiter used to have a Threshold to pull down and an Output to make up
 * for it. That is the same limiting with the knobs the other way round: the
 * threshold is how far the sound was driven into it, and the two together
 * were its ceiling.
 */
const upgradeValues = (saved: Record<string, unknown>) => {
    const { threshold, output } = saved;

    if (typeof threshold !== "number" || typeof output !== "number") {
        return saved;
    }

    return {
        ...saved,
        gain: clamp(-threshold, 0, MAX_GAIN_DB),
        ceiling: clamp(threshold + output, MIN_CEILING_DB, 0),
    };
};

type LimiterParam = keyof typeof params;

interface LimiterProcessor extends EffectProcessor<LimiterParam> {
    /** The peak level the limiter puts out, in dB. */
    getLevel: () => number;
    /** How far it is turning the sound down right now, in dB: 0 or below. */
    getReduction: () => number;
}

/** The most the reduction meter shows. The limiter can cut more than that. */
const MAX_REDUCTION_DB = 24;
const LEVEL_MARKS = [0, -12, -24, -36, -48];
const REDUCTION_MARKS = [0, -6, -12, -18, -24];

/** On the same scale as the track meters, so the colours fall at the same levels. */
const getLevelPosition = (level: number) =>
    Math.min(
        Math.max((level - MIN_VOLUME_DB) / (MAX_VOLUME_DB - MIN_VOLUME_DB), 0),
        1
    );

const getReductionPosition = (reduction: number) =>
    Math.min(Math.max(-reduction / MAX_REDUCTION_DB, 0), 1);

const LEVEL_COLORS = `linear-gradient(to top, var(--meter-low) ${getLevelPosition(-12) * 100}%, var(--meter-mid) ${getLevelPosition(-3) * 100}%, var(--meter-high) ${getLevelPosition(0) * 100}%)`;

interface BarMeterProps {
    label: string;
    /** "up" fills from the bottom, as a level does. "down" hangs from the top. */
    grows: "up" | "down";
    /** The values named along the bar, and which side of it they sit on. */
    marks: number[];
    marksSide: "left" | "right";
    background: string;
    /** Read every frame. Undefined until the effect's audio side exists. */
    getValue: () => number | undefined;
    /** How far along the bar a value reaches, from 0 to 1. */
    getPosition: (value: number) => number;
    format: (value: number) => string;
}

/**
 * A tall meter cut into LED segments like the track meters, with its value
 * under it. It writes to the DOM each frame rather than rendering.
 */
const BarMeter = ({
    label,
    grows,
    marks,
    marksSide,
    background,
    getValue,
    getPosition,
    format,
}: BarMeterProps) => {
    const fillRef = useRef<HTMLDivElement>(null);
    const readoutRef = useRef<HTMLSpanElement>(null);
    const getClipPath = (position: number) => {
        const hidden = (1 - position) * 100;

        return grows === "up"
            ? `inset(${hidden}% 0 0 0)`
            : `inset(0 0 ${hidden}% 0)`;
    };

    useAnimationFrame(() => {
        const value = getValue();

        if (value === undefined || !fillRef.current || !readoutRef.current) {
            return;
        }

        const text = format(value);

        fillRef.current.style.clipPath = getClipPath(getPosition(value));

        if (readoutRef.current.textContent !== text) {
            readoutRef.current.textContent = text;
        }
    });

    return (
        <div className="flex w-16 flex-col items-center gap-2">
            <span className="label-caps text-[9px] text-faint-foreground">
                {label}
            </span>

            <div
                className={cn(
                    "flex min-h-0 w-full flex-1 gap-1.5",
                    marksSide === "left"
                        ? "justify-end"
                        : "flex-row-reverse justify-end"
                )}
            >
                <div
                    aria-hidden
                    className="relative w-5 font-mono text-[8px] leading-none text-faint-foreground"
                >
                    {marks.map((mark) => (
                        <span
                            key={mark}
                            className={cn(
                                "absolute -translate-y-1/2",
                                marksSide === "left" ? "right-0" : "left-0"
                            )}
                            style={{
                                top: `${(grows === "up" ? 1 - getPosition(mark) : getPosition(mark)) * 100}%`,
                            }}
                        >
                            {Math.abs(mark)}
                        </span>
                    ))}
                </div>

                <div className="w-3 overflow-hidden rounded-[1px] bg-black/55 shadow-[inset_0_0_0_1px_oklch(1_0_0/0.06)]">
                    <div
                        ref={fillRef}
                        className="size-full"
                        style={{
                            background,
                            // A mask, so it leaves the clip path, which
                            // carries the value, alone.
                            maskImage: `repeating-linear-gradient(to ${grows === "up" ? "top" : "bottom"}, black 0 2px, transparent 2px 3px)`,
                            clipPath: getClipPath(0),
                        }}
                    />
                </div>
            </div>

            <span
                ref={readoutRef}
                className="font-mono text-[10px] whitespace-nowrap text-foreground/85"
            >
                {format(grows === "up" ? -Infinity : 0)}
            </span>
        </div>
    );
};

/**
 * Two meters side by side, then the knobs: the level the limiter puts out,
 * rising, and beside it how much it cuts off to hold that level, hanging from
 * the top.
 */
const LimiterEditor = ({
    knobs,
    getProcessor,
}: EffectEditorProps<LimiterParam, LimiterProcessor>) => (
    <div className="flex gap-5 self-stretch">
        <div className="flex gap-1">
            <BarMeter
                label="Level"
                grows="up"
                marks={LEVEL_MARKS}
                marksSide="left"
                background={LEVEL_COLORS}
                getValue={() => getProcessor()?.getLevel()}
                getPosition={getLevelPosition}
                format={formatVolume}
            />
            <BarMeter
                label="Reduction"
                grows="down"
                marks={REDUCTION_MARKS}
                marksSide="right"
                background="var(--meter-mid)"
                getValue={() => getProcessor()?.getReduction()}
                getPosition={getReductionPosition}
                format={formatDecibels}
            />
        </div>

        <div className="flex flex-col justify-center gap-3">
            {knobs.gain}
            {knobs.release}
            {knobs.ceiling}
        </div>
    </div>
);

export const LimiterEffect = defineEffect({
    type: "limiter",
    name: "Limiter",
    category: "dynamics",
    params,
    upgradeValues,
    createProcessor: (values): LimiterProcessor => {
        const gain = new Tone.Gain(Tone.dbToGain(values.gain));
        // Always at full scale, where a Web Audio compressor adds no makeup
        // gain of its own, so sound under it passes exactly as it came.
        const limiter = new Tone.Compressor({
            threshold: 0,
            release: values.release,
            attack: 0.001,
            ratio: 20,
            knee: 0,
        });
        // A 20:1 ratio still lets a twentieth of what's over through, and a
        // fast peak a little more. This straight line from -1 to 1 passes
        // everything up to full scale untouched and flattens the rest, so
        // the ceiling is never crossed. Not oversampled, which would ring
        // past it.
        const clip = new Tone.WaveShaper([-1, 1]);
        const ceiling = new Tone.Gain(Tone.dbToGain(values.ceiling));
        // The engine disconnects this last node when it rewires the chain,
        // so the level is read from the one before it.
        const output = new Tone.Gain();
        const level = createLevelTap(ceiling);

        const processor = createSerialProcessor<LimiterParam>(
            [gain, limiter, clip, ceiling, output],
            (next) => {
                smoothTo(gain.gain, Tone.dbToGain(next.gain));
                smoothTo(limiter.release, next.release);
                smoothTo(ceiling.gain, Tone.dbToGain(next.ceiling));
            }
        );

        return {
            ...processor,
            getLevel: level.getLevel,
            getReduction: createReductionReader(limiter, level.isSilent),
            dispose: () => {
                processor.dispose();
                level.dispose();
            },
        };
    },
    Editor: LimiterEditor,
});
