import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const buttonVariants = cva(
    "group/button inline-flex shrink-0 items-center justify-center rounded-md text-[13px] font-medium whitespace-nowrap transition-colors outline-none select-none disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    {
        variants: {
            variant: {
                /** A dialog's one main action: light, so it needs no colour. */
                default:
                    "bg-primary text-primary-foreground shadow-[inset_0_1px_0_oklch(1_0_0/0.5),0_1px_2px_oklch(0_0_0/0.4)] hover:bg-white active:bg-primary/85",
                outline:
                    "border border-border bg-white/4 text-foreground hover:bg-white/8 aria-expanded:bg-white/8",
                secondary:
                    "bg-muted text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
                ghost: "text-muted-foreground hover:bg-white/7 hover:text-foreground active:bg-white/10 aria-expanded:bg-white/9 aria-expanded:text-foreground",
                /**
                 * Everything that sits in a `Tray`: quiet when off, lit while
                 * pressed, or while the menu it opens is open.
                 */
                toggle: "text-muted-foreground hover:bg-white/7 hover:text-foreground aria-expanded:lit aria-expanded:hover:bg-[oklch(0.35_0_0)] aria-pressed:lit aria-pressed:hover:bg-[oklch(0.35_0_0)]",
                destructive:
                    "bg-destructive/14 text-destructive hover:bg-destructive/22",
                link: "text-foreground underline-offset-4 hover:underline",
            },
            size: {
                default: "h-8 gap-1.5 px-3",
                xs: "h-6 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
                sm: "h-7 gap-1 px-2.5 text-xs",
                lg: "h-9 gap-1.5 px-3.5",
                icon: "size-8",
                "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3.5",
                "icon-sm": "size-7",
                "icon-lg": "size-9",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    }
);

function Button({
    className,
    variant = "default",
    size = "default",
    ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
    return (
        <ButtonPrimitive
            data-slot="button"
            className={cn(buttonVariants({ variant, size, className }))}
            {...props}
        />
    );
}

export { Button, buttonVariants };
