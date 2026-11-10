import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface TrayProps {
    children: ReactNode;
    className?: string;
}

/** A dark, recessed tray that groups related controls. */
export const Tray = ({ children, className }: TrayProps) => (
    <div
        className={cn(
            "flex items-center gap-0.5 rounded-lg bg-display/80 p-0.5 shadow-[inset_0_1px_2px_oklch(0_0_0/0.45)] ring-1 ring-white/6",
            className
        )}
    >
        {children}
    </div>
);
