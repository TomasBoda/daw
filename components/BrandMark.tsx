import { cn } from "@/lib/utils";
import { useId } from "react";

interface BrandMarkProps {
    className?: string;
}

/** Nocturne's mark: a crescent over a waveform, on a violet tile. */
export const BrandMark = ({ className }: BrandMarkProps) => {
    // Several marks on one page must not share a gradient id.
    const gradientId = useId();

    return (
        <svg
            viewBox="0 0 64 64"
            role="img"
            aria-label="Nocturne"
            className={cn("shrink-0", className)}
        >
            <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#9d8cff" />
                    <stop offset="1" stopColor="#5b3fd6" />
                </linearGradient>
            </defs>
            <rect width="64" height="64" rx="15" fill={`url(#${gradientId})`} />
            <path
                d="M38 14a19 19 0 1 0 12 30A15 15 0 1 1 38 14z"
                fill="#f4f2ff"
            />
            <path
                d="M14 42c4 0 4-6 8-6s4 9 8 9 4-13 8-13 4 9 8 9 4-3 6-3"
                fill="none"
                stroke="#1d1640"
                strokeWidth={3.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.55}
            />
        </svg>
    );
};
