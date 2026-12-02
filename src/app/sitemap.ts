import type { MetadataRoute } from "next";

import { prisma } from "@/utils/prisma";
import { withDatabaseFallback } from "@/utils/db-errors";
import { getSiteUrl, postPath } from "@/lib/seo";

// The sitemap is a special route handler that Next caches by default;
// force it to run at request time so newly published posts show up
// without a redeploy.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const baseUrl = getSiteUrl();

    const posts = await withDatabaseFallback("sitemap:posts", null, () =>
        prisma.post.findMany({
            where: { published: true },
            select: { id: true, slug: true, updatedAt: true },
            orderBy: { updatedAt: "desc" },
        }),
    );

    const staticEntries: MetadataRoute.Sitemap = [
        {
            url: baseUrl,
            changeFrequency: "daily",
            priority: 1,
        },
        {
            url: `${baseUrl}/post`,
            changeFrequency: "weekly",
            priority: 0.9,
        },
        {
            url: `${baseUrl}/about-me`,
            changeFrequency: "monthly",
            priority: 0.5,
        },
        {
            url: `${baseUrl}/contact-me`,
            changeFrequency: "monthly",
            priority: 0.5,
        },
        {
            url: `${baseUrl}/feed.xml`,
            changeFrequency: "weekly",
            priority: 0.3,
        },
    ];

    const postEntries: MetadataRoute.Sitemap = (posts ?? []).map((p) => ({
        url: `${baseUrl}${postPath(p)}`,
        lastModified: p.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.8,
    }));

    return [...staticEntries, ...postEntries];
}
