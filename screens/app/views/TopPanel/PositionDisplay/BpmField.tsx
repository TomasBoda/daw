import { useDaw } from "@/hooks/useDaw";
import { MAX_BPM, MIN_BPM } from "@/lib/constants";
import { ChangeEvent, FocusEvent, KeyboardEvent, useState } from "react";

const BPM_ARROW_STEP = 1;
const BPM_SHIFT_ARROW_STEP = 10;

/** The tempo, typed in or stepped with the arrow keys. */
export const BpmField = () => {
    const { bpm, setBpm } = useDaw();
    /** What is being typed. Null while the field just shows the tempo. */
    const [draft, setDraft] = useState<string | null>(null);

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        setDraft(event.target.value.replace(/\D/g, ""));
    };

    const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
        const { value } = event.target;

        if (value !== "") {
            setBpm(Number(value));
        }

        setDraft(null);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.currentTarget.blur();
        } else if (event.key === "Escape") {
            // Blurring commits what the field holds, so put the tempo back.
            event.currentTarget.value = String(bpm);
            event.currentTarget.blur();
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();

            const step = event.shiftKey ? BPM_SHIFT_ARROW_STEP : BPM_ARROW_STEP;

            setBpm(bpm + (event.key === "ArrowUp" ? step : -step));
            setDraft(null);
        }
    };

    return (
        <input
            type="text"
            inputMode="numeric"
            maxLength={3}
            aria-label="Tempo in beats per minute"
            title={`Type a tempo from ${MIN_BPM} to ${MAX_BPM}, or use the up and down arrows`}
            className="-mx-1 w-12 rounded-lg bg-transparent px-1 text-center text-primary outline-none hover:bg-white/5 focus:bg-primary/12 focus:ring-1 focus:ring-primary/50"
            value={draft ?? bpm}
            onChange={handleChange}
            onFocus={(event) => event.target.select()}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
        />
    );
};
