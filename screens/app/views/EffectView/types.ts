import type { EffectInstance, Track } from "@/lib/daw/tracks";

export interface EffectViewProps {
    track: Track;
    effect: EffectInstance;
}
