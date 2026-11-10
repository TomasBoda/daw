import type { RegionRange, StretchRange } from "@/lib/daw/tracks";
import { createContext, Dispatch, SetStateAction, useContext } from "react";
import type { TrimEdge } from "./TrimHandle";

/**
 * A drag that changes regions, shared by every clip it involves, so selected
 * regions move, trim or stretch together. The clip that was pressed drives it, and each
 * clip in `regionIds` draws itself from it until the pointer is released.
 */
export type RegionGesture =
    | {
          kind: "move";
          regionIds: string[];
          deltaSeconds: number;
          /** How many tracks down, or up when negative. */
          deltaLanes: number;
          /** Alt-drag: the originals stay and copies land at the offset. */
          isCopy: boolean;
      }
    | {
          kind: "trim";
          regionIds: string[];
          edge: TrimEdge;
          ranges: Map<string, RegionRange>;
      }
    | {
          /** Option-drag on an edge: squashes or prolongs the audio. */
          kind: "stretch";
          regionIds: string[];
          edge: TrimEdge;
          ranges: Map<string, StretchRange>;
      };

interface RegionGestureContextValue {
    gesture: RegionGesture | null;
    setGesture: Dispatch<SetStateAction<RegionGesture | null>>;
}

export const RegionGestureContext = createContext<RegionGestureContextValue>({
    gesture: null,
    setGesture: () => {},
});

export const useRegionGesture = () => useContext(RegionGestureContext);
