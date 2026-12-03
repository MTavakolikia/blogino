import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * Blogino's brand mark.
 *
 * The identity is typographic: a serif "B" set inside a hairline square (the
 * printer's block) beside the serif wordmark. No icons, no gradients — the
 * mark should read like a masthead on a printed page.
 */

const sizeMap = {
    sm: { mark: "h-7 w-7 text-[0.95rem]", word: "text-[1.0625rem]", gap: "gap-2" },
    md: { mark: "h-8 w-8 text-[1.1rem]", word: "text-[1.25rem]", gap: "gap-2.5" },
    lg: { mark: "h-11 w-11 text-[1.5rem]", word: "text-[1.75rem]", gap: "gap-3" },
} as const;

export type LogoSize = keyof typeof sizeMap;

export function LogoMark({
    size = "md",
    className,
}: {
    size?: LogoSize;
    className?: string;
}) {
    const s = sizeMap[size];
    return (
        <span
            aria-hidden
            className={cn(
                "relative inline-flex shrink-0 items-center justify-center border border-foreground/25 font-serif font-semibold leading-none text-primary",
                s.mark,
                className,
            )}
        >
            B
        </span>
    );
}

export function Wordmark({
    size = "md",
    className,
}: {
    size?: LogoSize;
    className?: string;
}) {
    const s = sizeMap[size];
    return (
        <span
            className={cn(
                "font-serif font-semibold leading-none tracking-[-0.02em] text-foreground",
                s.word,
                className,
            )}
        >
            Blogino
            <span className="text-primary">.</span>
        </span>
    );
}

export function Brand({
    size = "md",
    href = "/",
    showTagline = false,
    className,
    onClick,
}: {
    size?: LogoSize;
    href?: string | null;
    showTagline?: boolean;
    className?: string;
    onClick?: () => void;
}) {
    const s = sizeMap[size];

    const content = (
        <>
            <span className={cn("flex items-center", s.gap)}>
                <LogoMark size={size} />
                <Wordmark size={size} />
            </span>
            {showTagline && (
                <span className="mt-1.5 block text-[0.6875rem] uppercase tracking-[0.16em] text-muted-foreground">
                    An independent magazine
                </span>
            )}
        </>
    );

    if (!href) {
        return <span className={cn("inline-flex flex-col", className)}>{content}</span>;
    }

    return (
        <Link
            href={href}
            onClick={onClick}
            aria-label="Blogino — home"
            className={cn(
                "inline-flex flex-col transition-opacity hover:opacity-80 focus-visible:opacity-100",
                className,
            )}
        >
            {content}
        </Link>
    );
}
