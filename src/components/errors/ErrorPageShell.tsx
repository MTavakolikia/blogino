import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, ArrowRight, Compass, Home, LayoutDashboard, LogIn, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Blogino's shared error-page system.
 *
 * Every error and fallback page — 404, 401, 403, 500, 503, global errors and
 * database outages — renders through this shell: a large typographic code, an
 * editorial serif headline, a short plain-English explanation and a small set
 * of next steps. Never a stack trace, never a raw framework message.
 *
 * The frame uses printer's crop marks rather than a card: it reads as a page
 * from a magazine, which is the identity the rest of the product follows.
 */
export function ErrorPageShell({
    code,
    eyebrow,
    title,
    description,
    actions,
    icon: Icon,
    reference,
    footnote,
    className,
    align = "center",
    framed = true,
}: {
    /** The large typographic mark — "404", "500", "403"… */
    code: string;
    eyebrow?: string;
    title: string;
    description: string;
    actions?: React.ReactNode;
    icon?: LucideIcon;
    /** A safe, non-technical reference (e.g. Next.js error digest). */
    reference?: string | null;
    footnote?: React.ReactNode;
    className?: string;
    align?: "center" | "left";
    framed?: boolean;
}) {
    return (
        <div
            className={cn(
                "relative mx-auto w-full max-w-2xl px-6 py-16 md:py-24",
                align === "center" && "text-center",
                className,
            )}
        >
            {framed && <CropMarks />}

            {eyebrow && (
                <p className="eyebrow">
                    {eyebrow}
                </p>
            )}

            <p
                aria-hidden
                className="mt-3 select-none font-serif text-[6.5rem] font-medium leading-[0.85] tracking-[-0.04em] text-primary/20 tabular-nums md:text-[9rem]"
            >
                {code}
            </p>

            <h1 className="mt-6 font-serif text-3xl font-medium leading-[1.12] tracking-tight text-foreground md:text-[2.5rem]">
                {title}
            </h1>

            {Icon && (
                <span
                    className={cn(
                        "mt-5 inline-flex h-10 w-10 items-center justify-center border border-border bg-card text-muted-foreground",
                        align === "center" && "mx-auto",
                    )}
                >
                    <Icon className="h-4 w-4" aria-hidden />
                </span>
            )}

            <p
                className={cn(
                    "mt-4 text-[0.9375rem] leading-relaxed text-muted-foreground",
                    align === "center" ? "mx-auto max-w-lg" : "max-w-xl",
                )}
            >
                {description}
            </p>

            {actions && (
                <div
                    className={cn(
                        "mt-9 flex flex-wrap items-center gap-x-3 gap-y-2",
                        align === "center" && "justify-center",
                    )}
                >
                    {actions}
                </div>
            )}

            {reference && (
                <p className="mt-8 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground/70">
                    Reference {reference}
                </p>
            )}

            {footnote && (
                <div className="mt-8 border-t border-border pt-5 text-sm text-muted-foreground">
                    {footnote}
                </div>
            )}
        </div>
    );
}

/** Four hairline corner ticks — the printed-page cue, not a border. */
function CropMarks() {
    const mark =
        "pointer-events-none absolute h-4 w-4 border-foreground/20";
    return (
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block">
            <span className={cn(mark, "left-0 top-0 border-l border-t")} />
            <span className={cn(mark, "right-0 top-0 border-r border-t")} />
            <span className={cn(mark, "bottom-0 left-0 border-b border-l")} />
            <span className={cn(mark, "bottom-0 right-0 border-b border-r")} />
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Shared actions                                                      */
/* ------------------------------------------------------------------ */

export function ErrorHomeAction({ primary = true }: { primary?: boolean }) {
    return (
        <Button asChild size="lg" variant={primary ? "default" : "outline"}>
            <Link href="/">
                <Home className="h-4 w-4" /> Back home
            </Link>
        </Button>
    );
}

export function ErrorBrowseAction({ label = "Explore articles" }: { label?: string }) {
    return (
        <Button asChild size="lg" variant="outline">
            <Link href="/post">
                <Compass className="h-4 w-4" /> {label}
            </Link>
        </Button>
    );
}

export function ErrorSignInAction({ next }: { next?: string }) {
    const href = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
    return (
        <Button asChild size="lg">
            <Link href={href}>
                <LogIn className="h-4 w-4" /> Sign in
            </Link>
        </Button>
    );
}

export function ErrorDashboardAction({ label = "Go to dashboard" }: { label?: string }) {
    return (
        <Button asChild size="lg" variant="outline">
            <Link href="/dashboard">
                <LayoutDashboard className="h-4 w-4" /> {label}
            </Link>
        </Button>
    );
}

export function ErrorBackAction() {
    return (
        <Button asChild size="lg" variant="ghost">
            <Link href="/post">
                <ArrowLeft className="h-4 w-4" /> Back to articles
            </Link>
        </Button>
    );
}

export function RetryAction({ onRetry }: { onRetry: () => void }) {
    return (
        <Button size="lg" onClick={onRetry}>
            <RefreshCw className="h-4 w-4" /> Try again
        </Button>
    );
}

/** A quiet row of "maybe you meant" links for 404s. */
export function ErrorSuggestions() {
    const links = [
        { href: "/", label: "Home" },
        { href: "/post", label: "All articles" },
        { href: "/about-me", label: "About" },
        { href: "/contact-me", label: "Contact" },
    ];

    return (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="eyebrow-muted">Try</span>
            {links.map((link) => (
                <Link
                    key={link.href}
                    href={link.href}
                    className="group inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                    {link.label}
                    <ArrowRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                </Link>
            ))}
        </div>
    );
}
