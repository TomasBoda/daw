import { ReactNode } from "react";

interface FieldProps {
    label: string;
    children: ReactNode;
}

/** A labelled row of the Bounce form. */
export const Field = ({ label, children }: FieldProps) => (
    <div className="grid grid-cols-[6.5rem_1fr] items-center gap-3">
        <span className="text-[12px] text-muted-foreground">{label}</span>
        {children}
    </div>
);
