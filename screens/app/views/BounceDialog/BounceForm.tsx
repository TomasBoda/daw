import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/SegmentedControl";
import { useDaw } from "@/hooks/useDaw";
import {
    BOUNCE_SAMPLE_RATES,
    MAX_MP3_SAMPLE_RATE,
    MP3_BITRATES,
    NORMALIZE_PEAK_DB,
    WAV_BIT_DEPTHS,
} from "@/lib/constants";
import { estimateFileSize, type AudioFormat } from "@/lib/daw/audioEncoding";
import { getSongEnd, type BounceSettings } from "@/lib/daw/bounce";
import { formatDuration, formatMegabytes } from "@/lib/daw/format";
import { AudioLines } from "lucide-react";
import { Field } from "./Field";
import { ToggleField } from "./ToggleField";

interface BounceFormProps {
    settings: BounceSettings;
    onChange: (settings: BounceSettings) => void;
    onCancel: () => void;
    onBounce: () => void;
}

/** The Bounce dialog's settings, summary and buttons. */
export const BounceForm = ({
    settings,
    onChange,
    onCancel,
    onBounce,
}: BounceFormProps) => {
    const { tracks, loop, projectName } = useDaw();
    const songSeconds = getSongEnd(tracks);
    const seconds =
        settings.range === "loop" && loop ? loop.end - loop.start : songSeconds;
    const update = (changes: Partial<BounceSettings>) =>
        onChange({ ...settings, ...changes });

    const setFormat = (format: AudioFormat) =>
        update({
            format,
            // MP3 tops out at 48 kHz.
            sampleRate:
                format === "mp3"
                    ? Math.min(settings.sampleRate, MAX_MP3_SAMPLE_RATE)
                    : settings.sampleRate,
        });

    const size = estimateFileSize(seconds, settings.format, {
        bitDepth: settings.wavBitDepth,
        bitrate: settings.mp3Bitrate,
        sampleRate: settings.sampleRate,
    });

    return (
        <>
            <div className="flex flex-col gap-3.5 px-5">
                <Field label="Range">
                    <SegmentedControl
                        label="Range"
                        value={settings.range}
                        options={[
                            { value: "song", label: "Whole song" },
                            {
                                value: "loop",
                                label: "Loop",
                                disabled: !loop,
                                title: loop
                                    ? undefined
                                    : "Drag on the loop strip to create a loop first",
                            },
                        ]}
                        onChange={(range) => update({ range })}
                    />
                </Field>
                <Field label="Format">
                    <SegmentedControl
                        label="Format"
                        value={settings.format}
                        options={[
                            { value: "wav", label: "WAV" },
                            { value: "mp3", label: "MP3" },
                        ]}
                        onChange={setFormat}
                    />
                </Field>
                {settings.format === "wav" ? (
                    <Field label="Bit depth">
                        <SegmentedControl
                            label="Bit depth"
                            value={settings.wavBitDepth}
                            options={WAV_BIT_DEPTHS.map((depth) => ({
                                value: depth,
                                label:
                                    depth === 32 ? "32 float" : `${depth}-bit`,
                            }))}
                            onChange={(wavBitDepth) => update({ wavBitDepth })}
                        />
                    </Field>
                ) : (
                    <Field label="Bitrate">
                        <SegmentedControl
                            label="Bitrate"
                            value={settings.mp3Bitrate}
                            options={MP3_BITRATES.map((bitrate) => ({
                                value: bitrate,
                                label: `${bitrate}k`,
                            }))}
                            onChange={(mp3Bitrate) => update({ mp3Bitrate })}
                        />
                    </Field>
                )}
                <Field label="Sample rate">
                    <SegmentedControl
                        label="Sample rate"
                        value={settings.sampleRate}
                        options={BOUNCE_SAMPLE_RATES.map((rate) => ({
                            value: rate,
                            label: `${rate / 1000} kHz`,
                            disabled:
                                settings.format === "mp3" &&
                                rate > MAX_MP3_SAMPLE_RATE,
                            title:
                                settings.format === "mp3" &&
                                rate > MAX_MP3_SAMPLE_RATE
                                    ? "MP3 goes up to 48 kHz"
                                    : undefined,
                        }))}
                        onChange={(sampleRate) => update({ sampleRate })}
                    />
                </Field>
            </div>

            <div className="mx-5 flex flex-col gap-3.5 border-t pt-4">
                <ToggleField
                    label="Include effect tails"
                    description="Keep rendering until reverbs and delays fade out."
                    checked={settings.includeTail}
                    onChange={(includeTail) => update({ includeTail })}
                />
                <ToggleField
                    label="Normalize"
                    description={`Bring the loudest peak to ${String(NORMALIZE_PEAK_DB).replace("-", "−")} dB, up or down.`}
                    checked={settings.normalize}
                    onChange={(normalize) => update({ normalize })}
                />
            </div>

            <div className="flex items-center gap-2 border-t bg-black/15 px-5 py-3.5">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-white/7 text-foreground/90 ring-1 ring-white/8 ring-inset">
                        <AudioLines className="size-4" />
                    </div>
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-[12px] font-medium">
                            {projectName}.{settings.format}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                            {formatDuration(seconds)}
                            {settings.includeTail && " + tail"} · ≈{" "}
                            {formatMegabytes(size)}
                        </span>
                    </div>
                </div>
                <Button variant="ghost" onClick={onCancel}>
                    Cancel
                </Button>
                <Button className="px-3.5" onClick={onBounce}>
                    Bounce
                </Button>
            </div>
        </>
    );
};
