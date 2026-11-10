import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useDaw } from "@/hooks/useDaw";
import {
    estimateFileSize,
    MAX_MP3_SAMPLE_RATE,
    type AudioFormat,
} from "@/lib/daw/audioEncoding";
import {
    getSongEnd,
    NORMALIZE_PEAK_DB,
    type BounceSettings,
    type Mp3Bitrate,
    type WavBitDepth,
} from "@/lib/daw/bounce";
import { cn } from "@/lib/utils";
import { AudioLines } from "lucide-react";
import { ReactNode, useId, useState } from "react";
import { SegmentedControl } from "./SegmentedControl";

const SAMPLE_RATES = [44100, 48000, 96000];
const WAV_BIT_DEPTHS: WavBitDepth[] = [16, 24, 32];
const MP3_BITRATES: Mp3Bitrate[] = [128, 192, 256, 320];

const createDefaultSettings = (sampleRate: number): BounceSettings => ({
    range: "song",
    format: "wav",
    wavBitDepth: 24,
    mp3Bitrate: 320,
    // The rate the song already plays at, so nothing is resampled.
    sampleRate: SAMPLE_RATES.includes(sampleRate) ? sampleRate : 48000,
    includeTail: true,
    normalize: false,
});

const formatDuration = (seconds: number) => {
    const whole = Math.round(seconds);

    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

const formatMegabytes = (bytes: number) =>
    bytes < 1e6
        ? `${Math.max(bytes / 1e3, 1).toFixed(0)} KB`
        : `${(bytes / 1e6).toFixed(1)} MB`;

interface FieldProps {
    label: string;
    children: ReactNode;
}

const Field = ({ label, children }: FieldProps) => (
    <div className="grid grid-cols-[6.5rem_1fr] items-center gap-3">
        <span className="text-[12px] text-muted-foreground">{label}</span>
        {children}
    </div>
);

interface ToggleFieldProps {
    label: string;
    description: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}

const ToggleField = ({
    label,
    description,
    checked,
    onChange,
}: ToggleFieldProps) => {
    const id = useId();

    return (
        <div className="flex items-start justify-between gap-4">
            <label htmlFor={id} className="flex flex-col gap-0.5">
                <span className="text-[13px] font-medium">{label}</span>
                <span className="text-[12px] text-muted-foreground">
                    {description}
                </span>
            </label>
            <Switch
                id={id}
                checked={checked}
                onCheckedChange={onChange}
                className="mt-0.5"
            />
        </div>
    );
};

interface BounceFormProps {
    settings: BounceSettings;
    onChange: (settings: BounceSettings) => void;
    onCancel: () => void;
    onBounce: () => void;
}

const BounceForm = ({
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
            <div className="flex flex-col gap-3.5 px-6">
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
                        options={SAMPLE_RATES.map((rate) => ({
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

            <div className="mx-6 flex flex-col gap-3.5 border-t pt-4">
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

            <div className="flex items-center gap-3 border-t bg-surface/60 px-6 py-4">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/14 text-primary">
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
                <Button className="px-4" onClick={onBounce}>
                    Bounce
                </Button>
            </div>
        </>
    );
};

/**
 * Renders the song to an audio file. The settings stay as they were left
 * between bounces, so repeating one is a single click.
 */
export const BounceDialog = () => {
    const {
        isBounceDialogOpen,
        setBounceDialogOpen,
        bounceSong,
        getSampleRate,
    } = useDaw();
    const [settings, setSettings] = useState<BounceSettings | null>(null);

    return (
        <Dialog open={isBounceDialogOpen} onOpenChange={setBounceDialogOpen}>
            <DialogContent
                className={cn("gap-5 overflow-hidden p-0 sm:max-w-120")}
            >
                <DialogHeader className="px-6 pt-6">
                    <DialogTitle>Bounce</DialogTitle>
                    <DialogDescription>
                        Render the mix as you hear it to an audio file.
                    </DialogDescription>
                </DialogHeader>

                {/*
                 * Always rendered: the popup itself only mounts while open or
                 * animating, so the form stays visible as the dialog closes.
                 */}
                <BounceForm
                    // Read here, as the audio context exists once it's open.
                    settings={
                        settings ?? createDefaultSettings(getSampleRate())
                    }
                    onChange={setSettings}
                    onCancel={() => setBounceDialogOpen(false)}
                    onBounce={() => {
                        const chosen =
                            settings ?? createDefaultSettings(getSampleRate());

                        setSettings(chosen);
                        setBounceDialogOpen(false);
                        bounceSong(chosen);
                    }}
                />
            </DialogContent>
        </Dialog>
    );
};
