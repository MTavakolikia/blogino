import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { apiError, handleApiError, optionalString } from "@/utils/api-helpers";
import { slugify } from "@/lib/seo";
import { notify } from "@/lib/notifications";
import { logAudit } from "@/lib/audit";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseRouteId, readJsonValue } from "@/lib/security/validation";

const POST_INCLUDE = {
    author: { select: { id: true, firstName: true, lastName: true, profilePic: true } },
    category: { select: { id: true, name: true, slug: true } },
    _count: { select: { likes: true, comments: true } },
} as const;

type Params = { params: Promise<{ id: string }> };

/** Public can read published articles; owners and admins can read drafts. */
export async function GET(request: AuthenticatedRequest, { params }: Params) {
    const limit = await rateLimitGuard(request, "read.public");
    if (limit.response) return limit.response;

    try {
        const { id: rawId } = await params;
        const id = parseRouteId(rawId);
        if (!id) return apiError("That article doesn't exist.", 404, "NOT_FOUND");

        const post = await prisma.post.findUnique({
            where: { id },
            include: POST_INCLUDE,
        });

        if (!post) return apiError("That article doesn't exist.", 404, "NOT_FOUND");

        if (!post.published) {
            const authError = await authenticateAPI(request);
            if (authError) {
                // Drafts are invisible to anonymous readers.
                return apiError("That article doesn't exist.", 404, "NOT_FOUND");
            }
            if (request.user!.role !== "ADMIN" && request.user!.id !== post.authorId) {
                return apiError("That article doesn't exist.", 404, "NOT_FOUND");
            }
        }

        return NextResponse.json({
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
        });
    } catch (error) {
        return handleApiError(error, "posts.get");
    }
}

/**
 * Full content update (what the editor saves).
 *
 * Preserves the stored format (Tiptap HTML is saved verbatim) and never
 * changes publication state by accident: `published` is only touched when the
 * caller explicitly asks for a status change through PATCH.
 */
export async function PUT(request: AuthenticatedRequest, { params }: Params) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
        if (authError) return authError;

        const guard = await rateLimitGuard(request, "write", {
            userId: request.user!.id,
        });
        if (guard.response) return guard.response;

        const { id } = await params;
        const existing = await prisma.post.findUnique({
            where: { id },
            select: { id: true, authorId: true, slug: true, published: true },
        });

        if (!existing) return apiError("That article doesn't exist.", 404, "NOT_FOUND");

        const isAdmin = request.user!.role === "ADMIN";
        if (!isAdmin && existing.authorId !== request.user!.id) {
            return apiError("You can only edit your own articles.", 403, "FORBIDDEN");
        }

        const parsedBody = await readJsonValue(request, {
            maxBytes: 1024 * 1024,
            requestId: guard.context.requestId,
        });
        if (!parsedBody.ok) return parsedBody.response;

        const body = parsedBody.value;
        if (!body || typeof body !== "object") {
            return apiError("We couldn't read that request.", 400, "VALIDATION");
        }

        const payload = body as Record<string, unknown>;
        const data: Record<string, unknown> = {};

        if (typeof payload.title === "string") {
            const title = payload.title.trim();
            if (!title) return apiError("A title is required.", 400, "VALIDATION");
            data.title = title.slice(0, 200);
        }

        if (typeof payload.content === "string") {
            data.content = payload.content;
        }

        if ("excerpt" in payload) {
            data.excerpt = optionalString(payload.excerpt, 400);
        }

        if ("categoryId" in payload) {
            const categoryId = optionalString(payload.categoryId, 60);
            if (categoryId) {
                const category = await prisma.category.findUnique({
                    where: { id: categoryId },
                    select: { id: true },
                });
                if (!category) {
                    return apiError("That category no longer exists.", 400, "VALIDATION");
                }
            }
            data.categoryId = categoryId;
        }

        if (Array.isArray(payload.images)) {
            data.images = payload.images.filter(
                (value): value is string => typeof value === "string",
            );
        }

        if ("metaTitle" in payload) data.metaTitle = optionalString(payload.metaTitle, 120);
        if ("metaDescription" in payload) {
            data.metaDescription = optionalString(payload.metaDescription, 320);
        }

        if (typeof payload.slug === "string" || payload.slug === null) {
            const requested = optionalString(payload.slug, 120);
            const nextSlug = requested ? slugify(requested) : null;

            if (nextSlug && nextSlug !== existing.slug) {
                const clash = await prisma.post.findUnique({
                    where: { slug: nextSlug },
                    select: { id: true },
                });
                if (clash && clash.id !== id) {
                    return apiError(
                        "That URL slug is already used by another article.",
                        409,
                        "SLUG_TAKEN",
                    );
                }
            }

            data.slug = nextSlug;
        }

        if (Object.keys(data).length === 0) {
            return apiError("Nothing to update.", 400, "VALIDATION");
        }

        const post = await prisma.post.update({
            where: { id },
            data,
            include: POST_INCLUDE,
        });

        return NextResponse.json({
            ...post,
            status: post.published
                ? "PUBLISHED"
                : post.reviewRequestedAt
                    ? "IN_REVIEW"
                    : "DRAFT",
            createdAt: post.createdAt.toISOString(),
            updatedAt: post.updatedAt.toISOString(),
        });
    } catch (error) {
        return handleApiError(error, "posts.update");
    }
}

/**
 * Editorial workflow transitions.
 *
 * POST { action } where action is one of:
 *   submit-review | publish | unpublish | approve | request-changes | reject
 *
 * Authors drive their own drafts; only admins can approve, request changes or
 * publish someone else's work.
 */
export async function PATCH(request: AuthenticatedRequest, { params }: Params) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
        if (authError) return authError;

        const guard = await rateLimitGuard(request, "write", {
            userId: request.user!.id,
        });
        if (guard.response) return guard.response;

        const { id } = await params;
        const post = await prisma.post.findUnique({
            where: { id },
            select: {
                id: true,
                title: true,
                authorId: true,
                published: true,
                slug: true,
            },
        });

        if (!post) return apiError("That article doesn't exist.", 404, "NOT_FOUND");

        const isAdmin = request.user!.role === "ADMIN";
        const isOwner = post.authorId === request.user!.id;

        if (!isAdmin && !isOwner) {
            return apiError("You can only manage your own articles.", 403, "FORBIDDEN");
        }

        const parsedBody = await readJsonValue(request, {
            maxBytes: 8 * 1024,
            requestId: guard.context.requestId,
        });
        if (!parsedBody.ok) return parsedBody.response;

        const body = parsedBody.value;
        const action = (body as { action?: unknown } | null)?.action;
        const note = optionalString((body as { note?: unknown } | null)?.note, 500);
        const now = new Date();

        const adminOnly = new Set(["approve", "request-changes", "reject"]);
        if (typeof action === "string" && adminOnly.has(action) && !isAdmin) {
            return apiError(
                "Only an editor can make that decision.",
                403,
                "FORBIDDEN",
            );
        }

        switch (action) {
            case "submit-review": {
                if (post.published) {
                    return apiError(
                        "This article is already published.",
                        400,
                        "INVALID_STATE",
                    );
                }
                await prisma.post.update({
                    where: { id },
                    data: { reviewRequestedAt: now, reviewNote: null },
                });
                return NextResponse.json({ ok: true, status: "IN_REVIEW" });
            }

            case "publish":
            case "approve": {
                await prisma.post.update({
                    where: { id },
                    data: {
                        published: true,
                        approvedAt: now,
                        approvedById: request.user!.id,
                        reviewRequestedAt: null,
                        reviewNote: null,
                    },
                });

                if (!isOwner) {
                    await notify({
                        userId: post.authorId,
                        type: "ARTICLE_APPROVED",
                        title: "Your article was approved",
                        body: `“${post.title}” is now live.`,
                        href: post.slug ? `/post/${post.slug}` : `/dashboard/posts/${id}`,
                    });
                } else {
                    await notify({
                        userId: post.authorId,
                        type: "ARTICLE_PUBLISHED",
                        title: "Your article is live",
                        body: `“${post.title}” has been published.`,
                        href: post.slug ? `/post/${post.slug}` : `/dashboard/posts/${id}`,
                    });
                }

                await logAudit({
                    actionById: request.user!.id,
                    actionType: "UPDATE",
                    details: `Published article “${post.title}”`,
                    userId: post.authorId,
                    metadata: { postId: id },
                });

                return NextResponse.json({ ok: true, status: "PUBLISHED" });
            }

            case "unpublish": {
                await prisma.post.update({
                    where: { id },
                    data: { published: false, approvedAt: null },
                });
                return NextResponse.json({ ok: true, status: "IN_REVIEW" });
            }

            case "request-changes":
            case "reject": {
                await prisma.post.update({
                    where: { id },
                    data: { published: false, reviewRequestedAt: null, reviewNote: note },
                });

                await notify({
                    userId: post.authorId,
                    type: "ARTICLE_CHANGES_REQUESTED",
                    title:
                        action === "reject"
                            ? "An editor asked for a different angle"
                            : "An editor requested changes",
                    body:
                        note ??
                        "Open the article to read the editor’s notes and update your draft.",
                    href: `/dashboard/posts/${id}`,
                });

                await logAudit({
                    actionById: request.user!.id,
                    actionType: "UPDATE",
                    details: `${action === "reject" ? "Rejected" : "Requested changes on"} “${post.title}”`,
                    userId: post.authorId,
                    metadata: { postId: id, note },
                });

                return NextResponse.json({ ok: true, status: "DRAFT" });
            }

            default:
                return apiError(
                    "Unknown workflow action.",
                    400,
                    "VALIDATION",
                );
        }
    } catch (error) {
        return handleApiError(error, "posts.workflow");
    }
}

export async function DELETE(request: AuthenticatedRequest, { params }: Params) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
        if (authError) return authError;

        const guard = await rateLimitGuard(request, "write", {
            userId: request.user!.id,
        });
        if (guard.response) return guard.response;

        const { id } = await params;
        const post = await prisma.post.findUnique({
            where: { id },
            select: { id: true, title: true, authorId: true },
        });

        if (!post) return apiError("That article doesn't exist.", 404, "NOT_FOUND");

        const isAdmin = request.user!.role === "ADMIN";
        if (!isAdmin && post.authorId !== request.user!.id) {
            return apiError("You can only delete your own articles.", 403, "FORBIDDEN");
        }

        // Related rows (likes, saved entries, views, comments) are removed with
        // the article so no orphaned records are left behind.
        await prisma.$transaction([
            prisma.comment.deleteMany({ where: { postId: id } }),
            prisma.like.deleteMany({ where: { postId: id } }),
            prisma.savedPost.deleteMany({ where: { postId: id } }),
            prisma.postView.deleteMany({ where: { postId: id } }),
            prisma.post.delete({ where: { id } }),
        ]);

        await logAudit({
            actionById: request.user!.id,
            actionType: "DELETE",
            details: `Deleted article “${post.title}”`,
            userId: post.authorId,
            metadata: { postId: id },
        });

        return NextResponse.json({ ok: true });
    } catch (error) {
        return handleApiError(error, "posts.delete");
    }
}
