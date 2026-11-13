import {
    DropdownMenuGroup,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import {
    getCategoryInstruments,
    INSTRUMENT_CATEGORIES,
} from "@/lib/daw/instruments/registry";

interface InstrumentRadioItemsProps {
    /** The instrument currently loaded, which shows checked. */
    value: string;
    onChange: (type: string) => void;
}

/** Every instrument, grouped by category, for a menu that swaps one in. */
export const InstrumentRadioItems = ({
    value,
    onChange,
}: InstrumentRadioItemsProps) => (
    <DropdownMenuRadioGroup
        value={value}
        onValueChange={(type) => onChange(type as string)}
    >
        {INSTRUMENT_CATEGORIES.map((category) => (
            <DropdownMenuGroup key={category.id}>
                <DropdownMenuLabel>{category.name}</DropdownMenuLabel>
                {getCategoryInstruments(category.id).map(({ type, name }) => (
                    <DropdownMenuRadioItem key={type} value={type} closeOnClick>
                        {name}
                    </DropdownMenuRadioItem>
                ))}
            </DropdownMenuGroup>
        ))}
    </DropdownMenuRadioGroup>
);
