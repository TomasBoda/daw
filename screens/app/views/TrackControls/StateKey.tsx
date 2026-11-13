import { cn } from "@/lib/utils";

interface StateKeyProps {
    label: string;
    letter: string;
    isOn: boolean;
    /** Classes for the lit state, in the state's own colour. */
    onClassName: string;
    onClick: () => void;
}

/** A small square key that lights up in its state's colour, like Logic's. */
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
            "flex size-5 items-center justify-center rounded-sm text-[10px] leading-none font-semibold transition-colors outline-none",
            isOn
                ? cn(
                      "text-black/85 shadow-[inset_0_1px_0_oklch(1_0_0/0.4)]",
                      onClassName
                  )
                : "bg-white/6 text-muted-foreground ring-1 ring-white/8 ring-inset hover:bg-white/11 hover:text-foreground"
        )}
        onClick={onClick}
    >
        {letter}
    </button>
);
