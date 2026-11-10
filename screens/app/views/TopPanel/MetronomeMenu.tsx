import { Tray } from "@/components/Tray";
import { Button } from "@/components/ui/button";
import { useDaw } from "@/hooks/useDaw";
import { Metronome } from "lucide-react";

const MetronomeButton = () => {
    const daw = useDaw();

    return (
        <Button
            size="icon-sm"
            variant="toggle"
            aria-label="Metronome"
            aria-pressed={daw.isMetronomeOn}
            title="Metronome (K)"
            onClick={daw.toggleMetronome}
        >
            <Metronome />
        </Button>
    );
};

export const MetronomeMenu = () => {
    return (
        <Tray>
            <MetronomeButton />
        </Tray>
    );
};
