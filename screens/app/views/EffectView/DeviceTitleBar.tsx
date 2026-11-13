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
            "flex h-8 items-center gap-2 border-b bg-white/3 px-1.5 select-none",
            className
        )}
        {...props}
    >
        {leading}

        <span className="flex-1 truncate text-center text-[12px] font-medium">
            {title}
        </span>

        {children}
    </div>
);
