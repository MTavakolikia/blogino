import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { apiError, handleApiError } from "@/utils/api-helpers";
import { SEO, describePost, slugify, truncateText } from "@/lib/seo";
import { notifyAdmins } from "@/lib/notifications";
import { isPostStatus, statusFilter, type PostStatus } from "@/lib/post-status";
import { rateLimitGuard } from "@/lib/security/guard";
import { readJsonValue } from "@/lib/security/validation";

const POST_INCLUDE = {
    author: { select: { id: true, firstName: true, lastName: true, profilePic: true } },
    category: { select: { id: true, name: true, slug: true } },
    _count: { select: { likes: true, comments: true } },
} as const;

/**
 * Public archive listing.
 *
 * Default behaviour (no params) is unchanged: published articles, newest
 * first, 6 per page — the public pages and the typeahead rely on it.
 * Dashboard listings pass `scope=mine|all`, `status`, `authorId`, `categoryId`
 * and `sort` and receive the same shape plus status metadata.
 */
export async function GET(request: Request) {
    const limit = await rateLimitGuard(request, "read.public");
    if (limit.response) return limit.response;

    try {
        const { searchParams } = new URL(request.url);
        const page = Math.max(Number(searchParams.get("page")) || 1, 1);
        const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 6, 1), 100);
        const category = searchParams.get("category");
        const q = searchParams.get("q")?.trim();
        const sort = searchParams.get("sort");
        const statusParam = searchParams.get("status");
        const scope = searchParams.get("scope");
        const authorId = searchParams.get("authorId");

        const where: Record<string, unknown> = {};

        if (scope === "all" || scope === "mine") {
            // Dashboard scope. `mine` needs an identity, resolved below.
            if (scope === "mine") {
                const auth = await authenticateAPI(request as AuthenticatedRequest);
                if (auth) return auth;
                where.authorId = (request as AuthenticatedRequest).user!.id;
            } else {
                const auth = await authenticateAPI(request as AuthenticatedRequest, [
                    "ADMIN",
                    "AUTHOR",
                ]);
                if (auth) return auth;
                if ((request as AuthenticatedRequest).user!.role !== "ADMIN") {
                    where.authorId = (request as AuthenticatedRequest).user!.id;
                }
            }
        } else {
            where.published = true;
        }

        if (statusParam && isPostStatus(statusParam)) {
            Object.assign(where, statusFilter(statusParam as PostStatus));
        }

        if (category) where.categoryId = category;
        if (authorId) where.authorId = authorId;

        if (q) {
            where.OR = [
                { title: { contains: q, mode: "insensitive" } },
                { excerpt: { contains: q, mode: "insensitive" } },
            ];
        }

        const orderBy =
            sort === "oldest"
                ? { createdAt: "asc" as const }
                : sort === "title"
                    ? { title: "asc" as const }
                    : sort === "updated"
                        ? { updatedAt: "desc" as const }
                        : sort === "views"
                            ? { views: "desc" as const }
                            : sort === "popular"
                                ? { views: "desc" as const }
                                : { createdAt: "desc" as const };

        const [posts, total] = await Promise.all([
            prisma.post.findMany({
                where,
                skip: (page - 1) * limit,
                take: limit,
                orderBy,
                include: POST_INCLUDE,
            }),
            prisma.post.count({ where }),
        ]);

        return NextResponse.json({
            posts: posts.map((post) => ({
                ...post,
                status: post.published
                    ? "PUBLISHED"
                    : post.reviewRequestedAt
                        ? "IN_REVIEW"
                        : "DRAFT",
                createdAt: post.createdAt.toISOString(),
                updatedAt: post.updatedAt.toISOString(),
                approvedAt: post.approvedAt?.toISOString() ?? null,
                reviewRequestedAt: post.reviewRequestedAt?.toISOString() ?? null,
            })),
            total,
            page,
            totalPages: Math.max(Math.ceil(total / limit), 1),
        });
    } catch (error) {
        return handleApiError(error, "posts.list");
    }
}

/** Creates an article. The author is always the authenticated user. */
export async function POST(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
        if (authError) return authError;

        const guard = await rateLimitGuard(request, "write", {
            userId: request.user!.id,
        });
        if (guard.response) return guard.response;

        const parsedBody = await readJsonValue(request, {
            maxBytes: 1024 * 1024,
            requestId: guard.context.requestId,
        });
        if (!parsedBody.ok) return parsedBody.response;

        const body = parsedBody.value;
        if (!body || typeof body !== "object") {
            return apiError("We couldn't read that request.", 400, "VALIDATION");
        }

        const {
            title,
            content,
            categoryId,
            image,
            images,
            slug,
            excerpt,
            metaTitle,
            metaDescription,
            status,
        } = body as Record<string, unknown>;

        const cleanTitle = typeof title === "string" ? title.trim() : "";
        const cleanContent = typeof content === "string" ? content : "";

        if (!cleanTitle || !cleanContent.trim()) {
            return apiError(
                "A title and some content are required.",
                400,
                "VALIDATION",
            );
        }

        const desiredStatus =
            status === "IN_REVIEW" || status === "PUBLISHED" ? status : "DRAFT";

        let postSlug = typeof slug === "string" ? slugify(slug) : null;

        // Slugs are unique; a duplicate gets a short suffix rather than a 500.
        if (postSlug && (await prisma.post.findUnique({ where: { slug: postSlug } }))) {
            postSlug = `${postSlug}-${Date.now().toString(36).slice(-4)}`;
        }

        const cleanExcerpt = typeof excerpt === "string" ? excerpt.trim() || null : null;
        const cleanMetaTitle =
            typeof metaTitle === "string" ? metaTitle.trim() || null : null;
        const cleanMetaDescription =
            typeof metaDescription === "string" ? metaDescription.trim() : "";

        const autoMetaDescription = cleanMetaDescription
            ? cleanMetaDescription
            : describePost({ title: cleanTitle, excerpt: cleanExcerpt, content: cleanContent });

        const now = new Date();

        const post = await prisma.post.create({
            data: {
                title: cleanTitle.slice(0, 200),
                content: cleanContent,
                published: desiredStatus === "PUBLISHED",
                authorId: (request as AuthenticatedRequest).user!.id,
                categoryId: typeof categoryId === "string" && categoryId ? categoryId : null,
                images: Array.isArray(images)
                    ? images.filter((value): value is string => typeof value === "string")
                    : typeof image === "string" && image
                        ? [image]
                        : [],
                slug: postSlug,
                excerpt: cleanExcerpt,
                metaTitle: cleanMetaTitle ?? truncateText(cleanTitle, SEO.TITLE_MAX),
                metaDescription: autoMetaDescription,
                reviewRequestedAt: desiredStatus === "IN_REVIEW" ? now : null,
                approvedAt: desiredStatus === "PUBLISHED" ? now : null,
            },
            include: POST_INCLUDE,
        });

        if (desiredStatus === "IN_REVIEW") {
            await notifyAdmins({
                type: "SYSTEM",
                title: "A draft is waiting for review",
                body: `${(request as AuthenticatedRequest).user!.email} submitted “${post.title}”.`,
                href: `/dashboard/review`,
            });
        }

        return NextResponse.json(post, { status: 201 });
    } catch (error) {
        return handleApiError(error, "posts.create");
    }
}
