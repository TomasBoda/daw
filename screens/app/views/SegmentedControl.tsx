import { cn } from "@/lib/utils";
import { KeyboardEvent } from "react";

export interface SegmentOption<T> {
    value: T;
    label: string;
    disabled?: boolean;
    /** Explains a disabled option. */
    title?: string;
}

interface SegmentedControlProps<T> {
    label: string;
    value: T;
    options: SegmentOption<T>[];
    onChange: (value: T) => void;
    className?: string;
}

/** A row of mutually exclusive choices, like a radio group. */
export const SegmentedControl = <T extends string | number>({
    label,
    value,
    options,
    onChange,
    className,
}: SegmentedControlProps<T>) => {
    const enabled = options.filter(({ disabled }) => !disabled);

    // Arrow keys move between choices, as in a native radio group.
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const step = {
            ArrowRight: 1,
            ArrowDown: 1,
            ArrowLeft: -1,
            ArrowUp: -1,
        }[event.key];

        if (!step) {
            return;
        }

        event.preventDefault();

        const index = enabled.findIndex((option) => option.value === value);
        const next = enabled[(index + step + enabled.length) % enabled.length];
        const group = event.currentTarget;

        onChange(next.value);
        requestAnimationFrame(() =>
            group
                .querySelector<HTMLButtonElement>('[aria-checked="true"]')
                ?.focus()
        );
    };

    return (
        <div
            role="radiogroup"
            aria-label={label}
            className={cn(
                "grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg bg-display p-0.5 ring-1 ring-white/6",
                className
            )}
            onKeyDown={handleKeyDown}
        >
            {options.map((option) => {
                const isChecked = option.value === value;

                return (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={isChecked}
                        tabIndex={isChecked ? 0 : -1}
                        disabled={option.disabled}
                        title={option.title}
                        className="h-7 rounded-md px-2 text-[12px] font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground disabled:pointer-events-none disabled:opacity-35 aria-checked:bg-accent aria-checked:text-foreground aria-checked:shadow-[0_1px_2px_oklch(0_0_0/0.4),inset_0_1px_0_oklch(1_0_0/0.06)]"
                        onClick={() => onChange(option.value)}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
};
