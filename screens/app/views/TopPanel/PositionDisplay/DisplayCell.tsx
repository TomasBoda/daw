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
            "flex flex-col items-center justify-center gap-1 border-l border-white/6 px-4 first:border-l-0",
            className
        )}
    >
        <div className="font-mono text-[19px] leading-none font-medium tracking-tight text-foreground">
            {children}
        </div>
        <span className="text-[9px] leading-none font-semibold tracking-[0.16em] text-faint-foreground uppercase">
            {label}
        </span>
    </div>
);
