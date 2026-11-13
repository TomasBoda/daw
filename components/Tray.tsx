import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface TrayProps {
    children: ReactNode;
    className?: string;
}

/**
 * A recessed tray that groups related controls. Its buttons are `Button`s of
 * the `toggle` variant, 28 px tall, so every tray is the same height, and the
 * space around them equals the gap between them: the padding is the gap plus
 * the well's own 1 px edge.
 */
export const Tray = ({ children, className }: TrayProps) => (
    <div
        className={cn(
            "flex shrink-0 items-center gap-0.5 rounded-lg well p-[3px]",
            className
        )}
    >
        {children}
    </div>
);
