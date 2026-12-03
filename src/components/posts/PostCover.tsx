"use client";

import { useState } from "react";
import Image from "next/image";

import { cn } from "@/lib/utils";

const FALLBACK_COVER = "/images/article-fallback.svg";

/**
 * Cover image with a dependable editorial fallback. When an article has no
 * image (or the remote image fails), a bundled default cover is shown instead
 * of an empty frame.
 */
export default function PostCover({
    src,
    alt = "",
    label,
    sizes,
    priority,
    className,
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
            <div className="relative h-full w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={FALLBACK_COVER}
                    alt={alt || label || "Blogino article"}
                    className={cn("h-full w-full object-cover", className)}
                    loading={priority ? "eager" : "lazy"}
                />
                {label && (
                    <span className="absolute bottom-2 left-2 rounded-sm bg-background/95 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-foreground shadow-sm">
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
