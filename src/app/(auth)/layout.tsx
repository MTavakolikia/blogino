import { cookies } from "next/headers";
import type { Metadata } from "next";

import { getSiteUrl } from "@/lib/seo";

export const metadata: Metadata = {
    metadataBase: new URL(getSiteUrl()),
};

import { Toaster } from "@/components/ui/sonner";
import "@/styles/globals.css";

// Apply the saved theme class on first paint (same "theme" cookie as the
// main site) so auth pages match the rest of the app.
async function getThemeClass(): Promise<string> {
    try {
        const stored = (await cookies()).get("theme")?.value;
        return stored === "light" || stored === "dark" ? stored : "";
    } catch {
        return "";
    }
}

export default async function AuthLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    const themeClass = await getThemeClass();

    return (
        <html lang="en" suppressHydrationWarning className={themeClass || undefined}>
            <body className="bg-background text-foreground antialiased">
                {children}
                <Toaster position="top-center" />
            </body>
        </html>
    );
}
