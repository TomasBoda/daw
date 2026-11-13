import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ReactNode } from "react";
import "./globals.css";

const uiFont = Geist({
    subsets: ["latin"],
    variable: "--font-ui",
});

/** Every number: the time display, readouts and values. */
const numericFont = Geist_Mono({
    subsets: ["latin"],
    variable: "--font-numeric",
});

export const metadata: Metadata = {
    title: "DAWTX | Music in your browser",
    description: "Make music in your browser.",
};

export const viewport: Viewport = {
    colorScheme: "dark",
    themeColor: "#171717",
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
