import { useEffect, useRef } from "react";

/**
 * Calls `draw` on every animation frame while the component is mounted, for
 * readouts such as meters that write straight to the DOM instead of rendering.
 */
export const useAnimationFrame = (draw: () => void) => {
    const latestDraw = useRef(draw);

    useEffect(() => {
        latestDraw.current = draw;
    });

    useEffect(() => {
        let frame = 0;

        const tick = () => {
            latestDraw.current();
            frame = requestAnimationFrame(tick);
        };

        frame = requestAnimationFrame(tick);

        return () => cancelAnimationFrame(frame);
    }, []);
};
