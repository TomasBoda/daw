import { DEFAULT_PIXELS_PER_SECOND } from "@/lib/constants";
import { createContext, useContext } from "react";

/** The timeline's zoom, in pixels per second of audio. */
export const ScaleContext = createContext(DEFAULT_PIXELS_PER_SECOND);

export const usePixelsPerSecond = () => useContext(ScaleContext);
