import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    EFFECT_CATEGORIES,
    getCategoryEffects,
} from "@/lib/daw/effects/registry";
import { ReactNode } from "react";

interface EffectMenuProps {
    label: string;
    className: string;
    onSelect: (type: string) => void;
    /** When set, the menu also offers to empty the slot. */
    onRemove?: () => void;
    children: ReactNode;
}

/**
 * Lists every effect, to add one or swap one for another, grouped by category
 * as Logic's plug-in menu is: each category opens its effects on hover.
 */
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
            {EFFECT_CATEGORIES.map((category) => (
                <DropdownMenuSub key={category.id}>
                    <DropdownMenuSubTrigger>
                        {category.name}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="min-w-32">
                        {getCategoryEffects(category.id).map(
                            ({ type, name }) => (
                                <DropdownMenuItem
                                    key={type}
                                    onClick={() => onSelect(type)}
                                >
                                    {name}
                                </DropdownMenuItem>
                            )
                        )}
                    </DropdownMenuSubContent>
                </DropdownMenuSub>
            ))}
        </DropdownMenuContent>
    </DropdownMenu>
);
