"use client";

import { useState } from "react";
import Image from "next/image";
import { Newspaper } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Cover image with a quiet editorial fallback. Missing or failing images fall
 * back to warm paper and a hairline frame rather than a decorative gradient.
 */
export default function PostCover({
    src,
    alt = "",
    label,
    sizes,
    priority,
    className,
    iconClassName,
}: {
    src?: string | null;
    alt?: string;
    label?: string | null;
    sizes?: string;
    priority?: boolean;
    className?: string;
    iconClassName?: string;
}) {
    const [failed, setFailed] = useState(false);

    if (!src || failed) {
        return (
            <div
                aria-hidden="true"
                className={cn(
                    "relative flex h-full w-full flex-col items-center justify-center gap-2",
                    "border border-border/60 bg-[#F3F0E8] dark:bg-[#1E1C18]",
                )}
            >
                <div
                    className="pointer-events-none absolute inset-3 border border-border/40"
                    aria-hidden
                />
                <Newspaper
                    className={cn("relative h-9 w-9 text-primary/50", iconClassName)}
                    strokeWidth={1.5}
                />
                {label && (
                    <span className="relative px-4 text-center text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/80">
                        {label}
                    </span>
                )}
            </div>
        );
    }

    return (
        <Image
            src={src}
            alt={alt}
            fill
            sizes={sizes}
            priority={priority}
            onError={() => setFailed(true)}
            className={className}
        />
    );
}
