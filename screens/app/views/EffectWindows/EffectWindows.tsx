import { useDaw } from "@/hooks/useDaw";
import { EffectWindow } from "./EffectWindow";

/** Every open effect window, stacked in the order they were last touched. */
export const EffectWindows = () => {
    const { tracks, openEffectIds } = useDaw();

    return (
        <div className="pointer-events-none fixed inset-0 isolate z-40 overflow-hidden">
            {tracks.flatMap((track) =>
                track.effects
                    .filter(({ id }) => openEffectIds.includes(id))
                    .map((effect) => (
                        <EffectWindow
                            key={effect.id}
                            track={track}
                            effect={effect}
                            stackIndex={openEffectIds.indexOf(effect.id)}
                        />
                    ))
            )}
        </div>
    );
};
