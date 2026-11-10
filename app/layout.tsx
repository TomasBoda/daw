import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { Metadata, Viewport } from "next";
import { Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { ReactNode } from "react";
import "./globals.css";

const uiFont = Instrument_Sans({
    subsets: ["latin"],
    variable: "--font-ui",
});

/** Every number: the time display, readouts and values. */
const numericFont = JetBrains_Mono({
    subsets: ["latin"],
    variable: "--font-numeric",
});

export const metadata: Metadata = {
    title: "DAWTX | Music in your browser",
    description: "Make music in your browser.",
};

export const viewport: Viewport = {
    colorScheme: "dark",
    themeColor: "#121320",
};

interface RootLayoutProps {
    children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
    return (
        // Nocturne has no light theme.
        <html
            lang="en"
            className={cn("dark", uiFont.variable, numericFont.variable)}
        >
            <body>
                <TooltipProvider>{children}</TooltipProvider>
            </body>
        </html>
    );
}
