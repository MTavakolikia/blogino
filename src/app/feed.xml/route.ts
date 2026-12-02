import { prisma } from "@/utils/prisma";
import { getSiteUrl, postPath, stripHtml } from "@/lib/seo";

export const dynamic = "force-dynamic";

const MAX_ITEMS = 50;

function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

/**
 * RSS 2.0 feed of the latest published posts, auto-generated on every
 * request — new articles appear without any build step.
 */
export async function GET() {
    try {
        const posts = await prisma.post.findMany({
            where: { published: true },
            orderBy: { createdAt: "desc" },
            take: MAX_ITEMS,
            include: {
                author: { select: { firstName: true, lastName: true } },
                category: { select: { name: true } },
            },
        });

        const baseUrl = getSiteUrl();
        const lastBuild = new Date().toUTCString();

        const items = posts
            .map((post) => {
                const author = `${post.author.firstName} ${post.author.lastName}`;
                const link = `${baseUrl}${postPath(post)}`;
                const content = stripHtml(post.content);
                const description = escapeXml(
                    post.metaDescription ??
                        (content.length > 300 ? `${content.slice(0, 300)}…` : content),
                );
                const categories = post.category ? `<category>${escapeXml(post.category.name)}</category>` : "";

                return `    <item>
      <title>${escapeXml(post.metaTitle ?? post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid>${escapeXml(link)}</guid>
      <description>${description}</description>
      ${categories}
      <author>${escapeXml(author)}</author>
      <pubDate>${new Date(post.createdAt).toUTCString()}</pubDate>
    </item>`;
            })
            .join("\n");

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Blogino</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>Modern articles on technology, programming, design, business and more.</description>
    <language>en-us</language>
    <lastBuildDate>${lastBuild}</lastBuildDate>
    <atom:link href="${escapeXml(`${baseUrl}/feed.xml`)}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;

        return new Response(xml, {
            headers: {
                "Content-Type": "application/rss+xml; charset=utf-8",
            },
        });
    } catch (error) {
        console.error("Error generating RSS feed:", error);
        return new Response("Failed to generate feed", { status: 500 });
    }
}
