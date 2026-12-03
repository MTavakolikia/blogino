"use client";

import { useState } from "react";
import Image from "next/image";

import { cn } from "@/lib/utils";

/** Hosts that are not reliably reachable from the browser or the image optimizer. */
function needsLocalArtwork(src: string | null | undefined): boolean {
    if (!src) return true;
    try {
        const host = new URL(src, "https://blogino.local").hostname;
        return host === "loremflickr.com" || host === "picsum.photos";
    } catch {
        return true;
    }
}

/**
 * Article cover with a dependable local fallback. A missing, unsupported or
 * failing image becomes deterministic editorial artwork instead of an empty
 * frame, so every story in the archive has a visible thumbnail.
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
    const key = encodeURIComponent(alt || src || "Blogino");

    if (!src || failed || needsLocalArtwork(src)) {
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={`/api/covers/${key}`}
                alt={alt || label || "Article cover"}
                className={cn("h-full w-full object-cover", className)}
                loading={priority ? "eager" : "lazy"}
                sizes={sizes}
                aria-hidden={!alt}
            />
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
