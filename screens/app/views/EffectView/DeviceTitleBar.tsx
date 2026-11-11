import { cn } from "@/lib/utils";
import { ComponentProps, ReactNode } from "react";

interface DeviceTitleBarProps extends ComponentProps<"div"> {
    title: string;
    /** Sits left of the title, such as an effect's bypass button. */
    leading?: ReactNode;
}

/**
 * The bar across the top of an effect or instrument: `leading`, the title,
 * then whatever `children` adds on the right.
 */
export const DeviceTitleBar = ({
    title,
    leading,
    className,
    children,
    ...props
}: DeviceTitleBarProps) => (
    <div
        className={cn(
            "flex h-8 items-center gap-2 border-b border-black/40 bg-white/[0.035] px-1.5 shadow-[0_1px_0_oklch(1_0_0/0.03)] select-none",
            className
        )}
        {...props}
    >
        {leading}

        <span className="flex-1 truncate text-center text-[12px] font-semibold tracking-tight">
            {title}
        </span>

        {children}
    </div>
);
