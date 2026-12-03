import Link from "next/link";

import { Brand } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";

/**
 * The shared composition behind every authentication page.
 *
 * On large screens the form sits beside an editorial panel — masthead, a
 * pull-quote and three short columns describing what Blogino actually is
 * (read / write / edit). On small screens the panel is replaced by a compact
 * masthead above the form; nothing is merely hidden without a replacement.
 */
export function AuthShell({
    children,
    eyebrow,
    title,
    description,
    footer,
    className,
}: {
    children: React.ReactNode;
    eyebrow?: string;
    title: string;
    description?: string;
    footer?: React.ReactNode;
    className?: string;
}) {
    return (
        <div className="grid min-h-svh grid-cols-1 lg:grid-cols-[1.05fr_0.95fr]">
            <EditorialPanel />

            <div className="flex flex-col">
                {/* Compact masthead for small screens */}
                <header className="flex items-center justify-between px-5 pt-6 lg:hidden">
                    <Brand size="sm" />
                    <Link
                        href="/"
                        className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                        Back to site
                    </Link>
                </header>

                <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
                    <div className={cn("w-full max-w-[27rem]", className)}>
                        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
                        <h1 className="mt-2 font-serif text-[1.75rem] font-medium leading-[1.15] tracking-tight text-foreground sm:text-[2rem]">
                            {title}
                        </h1>
                        {description && (
                            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                                {description}
                            </p>
                        )}

                        <div className="mt-8">{children}</div>

                        {footer && (
                            <div className="mt-7 border-t border-border pt-5 text-sm text-muted-foreground">
                                {footer}
                            </div>
                        )}
                    </div>
                </main>

                <footer className="hidden px-12 pb-8 text-xs text-muted-foreground lg:block">
                    <div className="flex items-center gap-4">
                        <Link href="/about-me" className="hover:text-foreground">
                            About
                        </Link>
                        <Link href="/contact-me" className="hover:text-foreground">
                            Contact
                        </Link>
                        <Link href="/terms" className="hover:text-foreground">
                            Terms
                        </Link>
                        <Link href="/privacy" className="hover:text-foreground">
                            Privacy
                        </Link>
                        <span className="ml-auto">© {new Date().getFullYear()} Blogino</span>
                    </div>
                </footer>
            </div>
        </div>
    );
}

const COLUMNS = [
    {
        label: "Read",
        body: "Long-form articles on technology, design, business and science — written to be read, not skimmed.",
    },
    {
        label: "Write",
        body: "A distraction-free editor with drafts, cover images, SEO fields and autosave.",
    },
    {
        label: "Edit",
        body: "An editorial desk for review, publishing and organising everything the magazine prints.",
    },
];

function EditorialPanel() {
    return (
        <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-card px-12 py-10 lg:flex xl:px-16">
            <div aria-hidden className="paper-grid pointer-events-none absolute inset-0 opacity-40" />
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-b from-card/40 via-card/70 to-card"
            />

            <div className="relative">
                <Brand size="md" />
                <p className="mt-2 text-[0.6875rem] uppercase tracking-[0.18em] text-muted-foreground">
                    An independent magazine
                </p>
            </div>

            <div className="relative my-12 max-w-lg">
                <p className="eyebrow">In this issue</p>
                <blockquote className="mt-5 font-serif text-[2.1rem] font-medium leading-[1.15] tracking-[-0.01em] text-foreground xl:text-[2.5rem]">
                    “Good writing deserves a quiet place to be read.”
                </blockquote>
                <p className="mt-5 max-w-md text-sm leading-relaxed text-muted-foreground">
                    Blogino is a home for writing with room to breathe — no
                    autoplay, no noise, no endless scroll. Just articles, their
                    authors, and the people reading them.
                </p>
            </div>

            <div className="relative grid grid-cols-3 gap-6 border-t border-border pt-8">
                {COLUMNS.map((column) => (
                    <div key={column.label}>
                        <h2 className="text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-primary">
                            {column.label}
                        </h2>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                            {column.body}
                        </p>
                    </div>
                ))}
            </div>
        </aside>
    );
}
