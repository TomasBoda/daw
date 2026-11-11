import { useDaw } from "@/hooks/useDaw";
import { KEYBOARD_WINDOW_ID } from "@/lib/constants";
import { KeyboardWindow } from "../KeyboardWindow/KeyboardWindow";
import { EffectWindow } from "./EffectWindow";
import { InstrumentWindow } from "./InstrumentWindow";

/**
 * Every open effect and instrument window, and the keyboard, stacked in the
 * order they were last touched.
 */
export const EffectWindows = () => {
    const { tracks, openEffectIds } = useDaw();

    return (
        <div className="pointer-events-none fixed inset-0 isolate z-40 overflow-hidden">
            {tracks.flatMap((track) => [
                ...(track.instrument &&
                openEffectIds.includes(track.instrument.id)
                    ? [
                          <InstrumentWindow
                              // Keyed by track, so swapping the instrument
                              // keeps the window, and its place, on screen.
                              key={`instrument-${track.id}`}
                              track={track}
                              stackIndex={openEffectIds.indexOf(
                                  track.instrument.id
                              )}
                          />,
                      ]
                    : []),
                ...track.effects
                    .filter(({ id }) => openEffectIds.includes(id))
                    .map((effect) => (
                        <EffectWindow
                            key={effect.id}
                            track={track}
                            effect={effect}
                            stackIndex={openEffectIds.indexOf(effect.id)}
                        />
                    )),
            ])}

            {openEffectIds.includes(KEYBOARD_WINDOW_ID) && (
                <KeyboardWindow
                    stackIndex={openEffectIds.indexOf(KEYBOARD_WINDOW_ID)}
                />
            )}
        </div>
    );
};
