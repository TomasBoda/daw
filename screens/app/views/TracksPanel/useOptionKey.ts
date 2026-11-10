import { useEffect, useState } from "react";

/** Whether Option (Alt elsewhere) is held, to show what a drag will do. */
export const useOptionKey = () => {
    const [isDown, setIsDown] = useState(false);

    useEffect(() => {
        const update = (event: KeyboardEvent) => setIsDown(event.altKey);
        // Released in another window, the key up never arrives here.
        const release = () => setIsDown(false);

        window.addEventListener("keydown", update);
        window.addEventListener("keyup", update);
        window.addEventListener("blur", release);

        return () => {
            window.removeEventListener("keydown", update);
            window.removeEventListener("keyup", update);
            window.removeEventListener("blur", release);
        };
    }, []);

    return isDown;
};
