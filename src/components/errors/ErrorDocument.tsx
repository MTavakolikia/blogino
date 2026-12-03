import { cookies } from "next/headers";
import Link from "next/link";

import { Brand } from "@/components/brand/Logo";
import "@/styles/globals.css";

/**
 * A self-contained document for error pages that live outside the main site
 * shell (401/403 and the global boundary). It renders its own <html> because
 * these routes sit outside the (root) layout, and applies the saved theme
 * server-side from the same cookie the rest of the app uses.
 */
export async function ErrorDocument({ children }: { children: React.ReactNode }) {
    let themeClass = "";
    try {
        const stored = (await cookies()).get("theme")?.value;
        themeClass = stored === "light" || stored === "dark" ? stored : "";
    } catch {
        themeClass = "";
    }

    return (
        <html lang="en" suppressHydrationWarning className={themeClass || undefined}>
            <body className="min-h-svh bg-background text-foreground antialiased">
                <div className="flex min-h-svh flex-col">
                    <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
                        <Brand size="sm" />
                        <Link
                            href="/"
                            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                        >
                            Back to site
                        </Link>
                    </header>

                    <main className="flex flex-1 items-center justify-center">{children}</main>

                    <footer className="mx-auto w-full max-w-6xl border-t border-border px-6 py-6 text-xs text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-4">
                            <span>© {new Date().getFullYear()} Blogino</span>
                            <Link href="/terms" className="hover:text-foreground">
                                Terms
                            </Link>
                            <Link href="/privacy" className="hover:text-foreground">
                                Privacy
                            </Link>
                            <Link href="/contact-me" className="hover:text-foreground">
                                Contact
                            </Link>
                        </div>
                    </footer>
                </div>
            </body>
        </html>
    );
}
