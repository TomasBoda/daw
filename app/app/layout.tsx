import { DawProvider } from "@/hooks/useDaw";
import { ReactNode } from "react";

interface AppLayoutProps {
    children: ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
    return <DawProvider>{children}</DawProvider>;
}
