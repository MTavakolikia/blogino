import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import {
    SEO,
    describePost,
    slugify,
    stripHtml,
    truncateText,
} from "@/lib/seo";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody, routeIdSchema } from "@/lib/security/validation";

const bodySchema = z.object({
    title: z.string().trim().min(1).max(300),
    content: z.string().min(1).max(500_000),
    excerpt: z.string().trim().max(1_000).optional(),
    slug: z.string().trim().max(200).optional(),
    metaTitle: z.string().trim().max(200).optional(),
    metaDescription: z.string().trim().max(500).optional(),
    postId: routeIdSchema.optional(),
});

/**
 * Suggest SEO fields for a post draft before saving.
 * Body: { title, content, excerpt?, slug?, metaTitle? }
 */
export async function POST(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "seo.preview", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const parsed = await parseJsonBody(request, bodySchema, {
            maxBytes: 512 * 1024,
            requestId: limit.context.requestId,
        });
        if (!parsed.ok) return parsed.response;

        const body = parsed.data;
        const title = body.title;
        const content = body.content;

        const excerpt =
            body.excerpt ||
            truncateText(stripHtml(content).slice(0, SEO.EXCERPT_MAX * 2), SEO.EXCERPT_MAX);

        let slug = body.slug || slugify(title);
        const taken = (
            await prisma.post.findMany({
                where: { NOT: { id: body.postId ?? "" } },
                select: { slug: true },
            })
        ).map((p) => p.slug).filter((s): s is string => Boolean(s));

        let suffix = 2;
        while (taken.includes(slug)) {
            slug = `${slugify(title)}-${suffix++}`;
        }

        return NextResponse.json({
            slug,
            excerpt,
            metaTitle: body.metaTitle || truncateText(title, SEO.TITLE_MAX),
            metaDescription:
                body.metaDescription || describePost({ title, excerpt, content }),
        });
    } catch (error) {
        console.error("Error generating SEO preview:", error);
        return NextResponse.json(
            { error: "Failed to generate SEO fields", code: "SERVER_ERROR" },
            { status: 500 },
        );
    }
}
