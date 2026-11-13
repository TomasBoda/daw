import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
    return (
        <InputPrimitive
            type={type}
            data-slot="input"
            className={cn(
                "h-8 w-full min-w-0 rounded-md border border-input bg-display px-2.5 text-[13px] transition-colors outline-none placeholder:text-faint-foreground hover:border-white/16 focus-visible:border-white/30 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:border-destructive/60",
                className
            )}
            {...props}
        />
    );
}

export { Input };
