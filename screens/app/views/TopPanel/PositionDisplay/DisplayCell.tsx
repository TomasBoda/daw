import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface DisplayCellProps {
    label: string;
    className?: string;
    children: ReactNode;
}

/** One readout of the display: a large value over a small label. */
export const DisplayCell = ({
    label,
    className,
    children,
}: DisplayCellProps) => (
    <div
        className={cn(
            "flex flex-col items-center justify-center gap-1 border-l border-white/7 px-4 first:border-l-0",
            className
        )}
    >
        {/* As tall as its text, whatever it holds: a field is taller than a
            number, which would push its label lower than the others. */}
        <div className="flex h-4.25 items-center font-mono text-[17px] leading-none font-medium tracking-tight text-foreground">
            {children}
        </div>
        <span className="label-caps text-[8.5px] text-faint-foreground">
            {label}
        </span>
    </div>
);
