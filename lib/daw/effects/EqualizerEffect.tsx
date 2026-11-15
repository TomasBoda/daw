import { ReactNode, useCallback, useMemo } from "react";
import * as Tone from "tone";
import { formatDecibels, formatHertz, formatNumber } from "../format";
import {
    createSerialProcessor,
    defineEffect,
    EffectEditorProps,
    EffectProcessor,
    smoothTo,
} from "./effect";
import {
    createEqSpectra,
    EQ_MAX_GAIN_DB,
    EqGraph,
    type EqBand,
    type EqSpectra,
} from "./EqGraph";

const gainParam = (label: string) => ({
    label,
    min: -EQ_MAX_GAIN_DB,
    max: EQ_MAX_GAIN_DB,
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

interface EqualizerProcessor extends EffectProcessor<EqualizerParam> {
    /** The sound going into the EQ and coming out, for the graph. */
    getSpectra: () => EqSpectra;
}

interface BandProps {
    title: string;
    children: ReactNode;
}

const Band = ({ title, children }: BandProps) => (
    <div className="flex flex-col items-center gap-1.5">
        <span className="label-caps text-[9px] text-faint-foreground">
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
    const bands = useMemo<EqBand[]>(
        () => [
            {
                type: "lowshelf",
                frequency: values.lowFrequency,
                gain: values.lowGain,
                q: 1,
            },
            {
                type: "peaking",
                frequency: values.midFrequency,
                gain: values.midGain,
                q: values.midQ,
            },
            {
                type: "highshelf",
                frequency: values.highFrequency,
                gain: values.highGain,
                q: 1,
            },
        ],
        [values]
    );
    const getSpectra = useCallback(
        () => getProcessor()?.getSpectra(),
        [getProcessor]
    );

    return (
        // Stretches to the body's height, so the graph takes what the knobs
        // below leave.
        <div className="flex flex-col gap-3 self-stretch">
            <EqGraph bands={bands} getSpectra={getSpectra} />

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
    category: "eq",
    params,
    createProcessor: (values): EqualizerProcessor => {
        // Not Tone.Filter, which drives each filter's settings from a signal,
        // so the browser works out its coefficients for every sample. That
        // made each band cost about ten times as much CPU.
        // Where the sound arrives, for the graph's spectrum of it.
        const input = new Tone.Gain();
        const low = new Tone.BiquadFilter({
            type: "lowshelf",
            frequency: values.lowFrequency,
            gain: values.lowGain,
        });

        const mid = new Tone.BiquadFilter({
            type: "peaking",
            frequency: values.midFrequency,
            gain: values.midGain,
            Q: values.midQ,
        });

        const high = new Tone.BiquadFilter({
            type: "highshelf",
            frequency: values.highFrequency,
            gain: values.highGain,
        });

        const output = new Tone.Gain();
        const spectra = createEqSpectra(input, high);

        const processor = createSerialProcessor<EqualizerParam>(
            [input, low, mid, high, output],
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
            getSpectra: spectra.getSpectra,
            dispose: () => {
                processor.dispose();
                spectra.dispose();
            },
        };
    },
    Editor: EqualizerEditor,
});
