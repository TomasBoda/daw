import { getEffectDefinition } from "@/lib/daw/effects/registry";
import type { EffectInstance, Track } from "@/lib/daw/tracks";
import { EffectBody } from "../EffectView/EffectBody";
import { EffectTitleBar } from "../EffectView/EffectTitleBar";
import { FloatingWindow } from "./FloatingWindow";
import { WindowCloseButton } from "./WindowCloseButton";

interface EffectWindowProps {
    track: Track;
    effect: EffectInstance;
    stackIndex: number;
}

/** A floating editor for one effect, dragged by its title bar. */
export const EffectWindow = ({
    track,
    effect,
    stackIndex,
}: EffectWindowProps) => {
    const { name } = getEffectDefinition(effect.type);

    return (
        <FloatingWindow
            windowId={effect.id}
            label={`${track.name} ${name}`}
            stackIndex={stackIndex}
            titleBar={
                <EffectTitleBar
                    track={track}
                    effect={effect}
                    title={`${track.name} · ${name}`}
                >
                    <WindowCloseButton windowId={effect.id} name={name} />
                </EffectTitleBar>
            }
        >
            <EffectBody track={track} effect={effect} />
        </FloatingWindow>
    );
};
