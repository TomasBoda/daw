import { createContext, useContext } from "react";

/**
 * How much taller than full scale every waveform is drawn, the same for the
 * whole song. See `getWaveformScale`.
 */
export const WaveformScaleContext = createContext(1);

export const useWaveformScale = () => useContext(WaveformScaleContext);
