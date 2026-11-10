import { Switch } from "@/components/ui/switch";
import { useId } from "react";

interface ToggleFieldProps {
    label: string;
    description: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}

/** A switch with a label and a line explaining it. */
export const ToggleField = ({
    label,
    description,
    checked,
    onChange,
}: ToggleFieldProps) => {
    const id = useId();

    return (
        <div className="flex items-start justify-between gap-4">
            <label htmlFor={id} className="flex flex-col gap-0.5">
                <span className="text-[13px] font-medium">{label}</span>
                <span className="text-[12px] text-muted-foreground">
                    {description}
                </span>
            </label>
            <Switch
                id={id}
                checked={checked}
                onCheckedChange={onChange}
                className="mt-0.5"
            />
        </div>
    );
};
