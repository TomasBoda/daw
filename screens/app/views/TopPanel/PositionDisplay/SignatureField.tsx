import { useDaw } from "@/hooks/useDaw";
import { MAX_SIGNATURE_BEATS, SIGNATURE_UNITS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { ChangeEvent, FocusEvent, KeyboardEvent, useState } from "react";

interface SignaturePartProps {
    label: string;
    title: string;
    value: number;
    className: string;
    /** Called with what was typed, which may be out of range. */
    onCommit: (value: number) => void;
    /** Called for the Up (1) and Down (-1) arrow keys. */
    onStep: (direction: 1 | -1) => void;
}

/** One number of the signature, typed in or stepped like the tempo. */
const SignaturePart = ({
    label,
    title,
    value,
    className,
    onCommit,
    onStep,
}: SignaturePartProps) => {
    /** What is being typed. Null while the field just shows the number. */
    const [draft, setDraft] = useState<string | null>(null);

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        setDraft(event.target.value.replace(/\D/g, ""));
    };

    const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
        if (event.target.value !== "") {
            onCommit(Number(event.target.value));
        }

        setDraft(null);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.currentTarget.blur();
        } else if (event.key === "Escape") {
            // Blurring commits what the field holds, so put the number back.
            event.currentTarget.value = String(value);
            event.currentTarget.blur();
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            onStep(event.key === "ArrowUp" ? 1 : -1);
            setDraft(null);
        }
    };

    return (
        <input
            type="text"
            inputMode="numeric"
            maxLength={2}
            aria-label={label}
            title={title}
            className={cn(
                "w-6 rounded-sm bg-transparent px-0.5 outline-none hover:bg-white/6 focus:bg-white/10 focus:ring-1 focus:ring-white/25",
                className
            )}
            value={draft ?? value}
            onChange={handleChange}
            onFocus={(event) => event.target.select()}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
        />
    );
};

/**
 * The time signature: how many beats a bar holds, over which note a beat is.
 * Each is typed in or stepped with the arrow keys, like the tempo.
 */
export const SignatureField = () => {
    const { signature, setSignature } = useDaw();

    const stepUnit = (direction: 1 | -1) => {
        const unit =
            SIGNATURE_UNITS[
                SIGNATURE_UNITS.indexOf(signature.unit) + direction
            ];

        if (unit) {
            setSignature({ ...signature, unit });
        }
    };

    return (
        <div className="flex items-center">
            <SignaturePart
                label="Beats in a bar"
                title={`Type the beats in a bar, from 1 to ${MAX_SIGNATURE_BEATS}, or use the up and down arrows`}
                value={signature.beats}
                className="text-right"
                onCommit={(beats) => setSignature({ ...signature, beats })}
                onStep={(direction) =>
                    setSignature({
                        ...signature,
                        beats: signature.beats + direction,
                    })
                }
            />
            <span className="text-muted-foreground">/</span>
            <SignaturePart
                label="Note that counts as a beat"
                title={`Type the note a beat is (${SIGNATURE_UNITS.join(", ")}), or use the up and down arrows`}
                value={signature.unit}
                className="text-left"
                onCommit={(unit) => setSignature({ ...signature, unit })}
                onStep={stepUnit}
            />
        </div>
    );
};
