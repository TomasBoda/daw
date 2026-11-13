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
                    className="relative grow overflow-hidden rounded-full bg-black/55 shadow-[inset_0_0_0_1px_oklch(1_0_0/0.07)] select-none data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
                >
                    <SliderPrimitive.Indicator
                        data-slot="slider-range"
                        className="bg-white/40 select-none data-horizontal:h-full data-vertical:w-full"
                    />
                </SliderPrimitive.Track>
                {Array.from({ length: _values.length }, (_, index) => (
                    <SliderPrimitive.Thumb
                        data-slot="slider-thumb"
                        key={index}
                        className="z-10 block shrink-0 rounded-xs shadow-[0_1px_3px_oklch(0_0_0/0.7),0_0_0_1px_oklch(0_0_0/0.5),inset_0_1px_0_oklch(1_0_0/0.55)] select-none focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50 data-horizontal:h-4 data-horizontal:w-2.5 data-horizontal:bg-[linear-gradient(to_right,oklch(0.86_0_0)_0%,oklch(0.74_0_0)_40%,oklch(0.2_0_0)_40%,oklch(0.2_0_0)_60%,oklch(0.74_0_0)_60%,oklch(0.8_0_0)_100%)] data-vertical:h-4 data-vertical:w-6 data-vertical:bg-[linear-gradient(to_bottom,oklch(0.88_0_0)_0%,oklch(0.74_0_0)_44%,oklch(0.2_0_0)_44%,oklch(0.2_0_0)_56%,oklch(0.72_0_0)_56%,oklch(0.6_0_0)_100%)]"
                    />
                ))}
            </SliderPrimitive.Control>
        </SliderPrimitive.Root>
    );
}

export { Slider };
