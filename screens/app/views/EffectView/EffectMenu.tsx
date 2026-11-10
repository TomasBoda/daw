import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EFFECTS } from "@/lib/daw/effects/registry";
import { ReactNode } from "react";

interface EffectMenuProps {
    label: string;
    className: string;
    onSelect: (type: string) => void;
    /** When set, the menu also offers to empty the slot. */
    onRemove?: () => void;
    children: ReactNode;
}

/** Lists every effect, to add one or swap one for another. */
export const EffectMenu = ({
    label,
    className,
    onSelect,
    onRemove,
    children,
}: EffectMenuProps) => (
    <DropdownMenu>
        <DropdownMenuTrigger
            aria-label={label}
            title={label}
            className={className}
        >
            {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            {onRemove && (
                <>
                    <DropdownMenuItem onClick={onRemove}>
                        No Effect
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                </>
            )}
            {EFFECTS.map(({ type, name }) => (
                <DropdownMenuItem key={type} onClick={() => onSelect(type)}>
                    {name}
                </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
    </DropdownMenu>
);
