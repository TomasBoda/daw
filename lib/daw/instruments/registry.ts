import { AudioWaveform, Cloud, Drum, Piano, Sparkles, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { EffectValues } from "../effects/effect";
import { createId, type InstrumentInstance } from "../tracks";
import { AnalogBassInstrument } from "./AnalogBassInstrument";
import { Bass808Instrument } from "./Bass808Instrument";
import { ChoirPadInstrument } from "./ChoirPadInstrument";
import { ClapInstrument } from "./ClapInstrument";
import { ClavinetInstrument } from "./ClavinetInstrument";
import { ClosedHatInstrument } from "./ClosedHatInstrument";
import { CrashInstrument } from "./CrashInstrument";
import { Kick808Instrument } from "./Kick808Instrument";
import { MarimbaInstrument } from "./MarimbaInstrument";
import { OpenHatInstrument } from "./OpenHatInstrument";
import { PluckBassInstrument } from "./PluckBassInstrument";
import { PunchKickInstrument } from "./PunchKickInstrument";
import { ReeseBassInstrument } from "./ReeseBassInstrument";
import { SnareInstrument } from "./SnareInstrument";
import { SquareLeadInstrument } from "./SquareLeadInstrument";
import { StringEnsembleInstrument } from "./StringEnsembleInstrument";
import { SynthBrassInstrument } from "./SynthBrassInstrument";
import { SynthPianoInstrument } from "./SynthPianoInstrument";
import { TomInstrument } from "./TomInstrument";
import { VibraphoneInstrument } from "./VibraphoneInstrument";
import { BellInstrument } from "./BellInstrument";
import { ElectricPianoInstrument } from "./ElectricPianoInstrument";
import type { InstrumentDefinition } from "./instrument";
import { OrganInstrument } from "./OrganInstrument";
import { PluckInstrument } from "./PluckInstrument";
import { SawLeadInstrument } from "./SawLeadInstrument";
import { SubBassInstrument } from "./SubBassInstrument";
import { WarmPadInstrument } from "./WarmPadInstrument";

export interface InstrumentCategory {
    id: string;
    name: string;
    icon: LucideIcon;
}

/** How the library groups instruments, in the order it lists them. */
export const INSTRUMENT_CATEGORIES: InstrumentCategory[] = [
    { id: "keys", name: "Keys", icon: Piano },
    { id: "drums", name: "Drums", icon: Drum },
    { id: "bass", name: "Bass", icon: AudioWaveform },
    { id: "leads", name: "Leads", icon: Zap },
    { id: "pads", name: "Pads", icon: Cloud },
    { id: "plucks", name: "Plucks", icon: Sparkles },
];

/**
 * Every instrument a track can play. A new instrument only needs adding here.
 * The first is the one new instrument tracks start with.
 */
export const INSTRUMENTS: InstrumentDefinition[] = [
    ElectricPianoInstrument,
    SynthPianoInstrument,
    OrganInstrument,
    ClavinetInstrument,
    BellInstrument,
    MarimbaInstrument,
    VibraphoneInstrument,
    Kick808Instrument,
    PunchKickInstrument,
    SnareInstrument,
    ClapInstrument,
    ClosedHatInstrument,
    OpenHatInstrument,
    TomInstrument,
    CrashInstrument,
    AnalogBassInstrument,
    SubBassInstrument,
    Bass808Instrument,
    ReeseBassInstrument,
    PluckBassInstrument,
    SawLeadInstrument,
    SquareLeadInstrument,
    WarmPadInstrument,
    StringEnsembleInstrument,
    SynthBrassInstrument,
    ChoirPadInstrument,
    PluckInstrument,
];

export const DEFAULT_INSTRUMENT_TYPE = INSTRUMENTS[0].type;

export const getInstrumentDefinition = (type: string) => {
    const definition = INSTRUMENTS.find(
        (instrument) => instrument.type === type
    );

    if (!definition) {
        throw new Error(`Unknown instrument: ${type}`);
    }

    return definition;
};

export const getCategoryInstruments = (categoryId: string) =>
    INSTRUMENTS.filter(({ category }) => category === categoryId);

const getDefaultValues = (definition: InstrumentDefinition): EffectValues =>
    Object.fromEntries(
        Object.entries(definition.params).map(([key, spec]) => [
            key,
            spec.default,
        ])
    );

/** Creates an instrument for a track, with every param at its default. */
export const createInstrumentInstance = (type: string): InstrumentInstance => ({
    id: createId("instrument"),
    type,
    values: getDefaultValues(getInstrumentDefinition(type)),
});

/**
 * Rebuilds an instrument from a saved project. Params the file doesn't have
 * keep their defaults, so old projects still open after an instrument gains one.
 */
export const restoreInstrumentInstance = (
    type: string,
    savedValues: Record<string, unknown>
): InstrumentInstance => {
    const instrument = createInstrumentInstance(type);

    for (const [key, spec] of Object.entries(
        getInstrumentDefinition(type).params
    )) {
        const saved = savedValues[key];

        if (typeof saved === "number" && Number.isFinite(saved)) {
            instrument.values[key] = Math.min(
                Math.max(saved, spec.min),
                spec.max
            );
        }
    }

    return instrument;
};
