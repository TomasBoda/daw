import { useDaw } from "@/hooks/useDaw";
import { EFFECT_BODY_HEIGHT } from "@/lib/constants";
import { getInstrumentDefinition } from "@/lib/daw/instruments/registry";
import type { Track } from "@/lib/daw/tracks";
import { EffectKnob } from "../EffectView/EffectKnob";
import { KnobGrid } from "../EffectView/KnobGrid";

interface InstrumentBodyProps {
    track: Track;
}

/**
 * An instrument's knobs, in param order, as tall as an effect so it lines up
 * beside them in the effects panel.
 */
export const InstrumentBody = ({ track }: InstrumentBodyProps) => {
    const { setInstrumentValue } = useDaw();

    if (!track.instrument) {
        return null;
    }

    const { values } = track.instrument;
    const { params } = getInstrumentDefinition(track.instrument.type);

    return (
        <div
            className="flex items-center justify-center overflow-hidden p-4"
            style={{ height: EFFECT_BODY_HEIGHT }}
        >
            <KnobGrid
                knobs={Object.entries(params).map(([param, spec]) => (
                    <EffectKnob
                        key={param}
                        spec={spec}
                        value={values[param]}
                        onChange={(value) =>
                            setInstrumentValue(track.id, param, value)
                        }
                    />
                ))}
            />
        </div>
    );
};
