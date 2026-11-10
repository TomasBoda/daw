import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { cn } from "cn";

function Slider({
    className,
    defaultValue,
    value,
    min = 0,
    max = 100,
    ...props
}: SliderPrimitive.Root.Props) {
    const _values = Array.isArray(value)
        ? value
        : Array.isArray(defaultValue)
          ? defaultValue
          : [min, max];

    return (
        <SliderPrimitive.Root
            className={cn(
                "data-horizontal:w-full data-vertical:h-full",
                className
            )}
            data-slot="slider"
            defaultValue={defaultValue}
            value={value}
            min={min}
            max={max}
            thumbAlignment="edge"
            {...props}
        >
            <SliderPrimitive.Control className="relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-16 data-vertical:w-auto data-vertical:flex-col">
                <SliderPrimitive.Track
                    data-slot="slider-track"
                    className="relative grow overflow-hidden rounded-full bg-black/40 shadow-[inset_0_0_0_1px_oklch(1_0_0/0.06)] select-none data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
                >
                    <SliderPrimitive.Indicator
                        data-slot="slider-range"
                        className="bg-foreground/55 select-none data-horizontal:h-full data-vertical:w-full"
                    />
                </SliderPrimitive.Track>
                {Array.from({ length: _values.length }, (_, index) => (
                    <SliderPrimitive.Thumb
                        data-slot="slider-thumb"
                        key={index}
                        className="z-10 block shrink-0 bg-[linear-gradient(to_bottom,oklch(0.97_0.005_275),oklch(0.8_0.01_275))] shadow-[0_1px_3px_oklch(0_0_0/0.6),0_0_0_1px_oklch(0_0_0/0.35)] transition-[box-shadow] select-none focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50 data-horizontal:h-5 data-horizontal:w-3 data-horizontal:rounded-[2.5px] data-horizontal:bg-[linear-gradient(to_right,oklch(0.93_0.005_275)_0%,oklch(0.78_0.01_275)_45%,oklch(0.3_0.01_275)_48%,oklch(0.3_0.01_275)_52%,oklch(0.78_0.01_275)_55%,oklch(0.9_0.005_275)_100%)] data-vertical:h-4 data-vertical:w-7 data-vertical:rounded-[3px] data-vertical:bg-[linear-gradient(to_bottom,oklch(0.93_0.005_275)_0%,oklch(0.78_0.01_275)_45%,oklch(0.3_0.01_275)_48%,oklch(0.3_0.01_275)_52%,oklch(0.78_0.01_275)_55%,oklch(0.9_0.005_275)_100%)]"
                    />
                ))}
            </SliderPrimitive.Control>
        </SliderPrimitive.Root>
    );
}

export { Slider };
