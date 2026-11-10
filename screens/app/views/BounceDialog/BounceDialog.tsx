import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useDaw } from "@/hooks/useDaw";
import type { BounceSettings } from "@/lib/daw/bounce";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { BounceForm } from "./BounceForm";
import { createDefaultSettings } from "./createDefaultSettings";

/**
 * Renders the song to an audio file. The settings stay as they were left
 * between bounces, so repeating one is a single click.
 */
export const BounceDialog = () => {
    const daw = useDaw();

    const [settings, setSettings] = useState<BounceSettings | null>(null);

    return (
        <Dialog
            open={daw.isBounceDialogOpen}
            onOpenChange={daw.setBounceDialogOpen}
        >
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
                        settings ?? createDefaultSettings(daw.getSampleRate())
                    }
                    onChange={setSettings}
                    onCancel={() => daw.setBounceDialogOpen(false)}
                    onBounce={() => {
                        const chosen =
                            settings ??
                            createDefaultSettings(daw.getSampleRate());

                        setSettings(chosen);
                        daw.setBounceDialogOpen(false);
                        daw.bounceSong(chosen);
                    }}
                />
            </DialogContent>
        </Dialog>
    );
};
