import Link from "next/link";
import { Rss } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * The Blogino masthead used across the public site and the dashboard so the
 * brand reads identically everywhere: an ocean-tinted square with an RSS mark
 * beside the wordmark. No serif monogram variant in the product shell.
 */
export function SiteLogo({
    href = "/",
    size = "md",
    className,
    wordmarkClassName,
}: {
    href?: string;
    size?: "sm" | "md";
    className?: string;
    wordmarkClassName?: string;
}) {
    const small = size === "sm";

    return (
        <Link
            href={href}
            aria-label="Blogino — home"
            className={cn("group flex shrink-0 items-center gap-2", className)}
        >
            <span
                className={cn(
                    "flex shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary/20",
                    small ? "h-8 w-8" : "h-9 w-9",
                )}
            >
                <Rss className={small ? "h-4 w-4" : "h-5 w-5"} aria-hidden />
            </span>
            <span
                className={cn(
                    "font-semibold tracking-tighter",
                    small ? "text-base" : "hidden text-lg sm:block",
                    wordmarkClassName,
                )}
            >
                Blogino
            </span>
        </Link>
    );
}
