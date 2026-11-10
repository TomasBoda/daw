import { cn } from "@/lib/utils";

interface StateKeyProps {
    label: string;
    letter: string;
    isOn: boolean;
    /** Classes for the lit state, in the state's own colour. */
    onClassName: string;
    onClick: () => void;
}

/** A small square key that lights up, like Logic's Mute and Solo. */
export const StateKey = ({
    label,
    letter,
    isOn,
    onClassName,
    onClick,
}: StateKeyProps) => (
    <button
        type="button"
        aria-label={label}
        aria-pressed={isOn}
        title={label}
        className={cn(
            "flex size-5 items-center justify-center rounded-lg text-[10px] leading-none font-bold transition-colors outline-none",
            isOn
                ? cn(
                      "text-black/80 shadow-[inset_0_1px_0_oklch(1_0_0/0.35)]",
                      onClassName
                  )
                : "bg-white/6 text-muted-foreground ring-1 ring-white/[0.07] hover:bg-white/10 hover:text-foreground"
        )}
        onClick={onClick}
    >
        {letter}
    </button>
);
