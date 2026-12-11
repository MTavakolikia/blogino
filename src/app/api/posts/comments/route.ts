import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/utils/prisma";
import { authenticateAPI, AuthenticatedRequest } from "@/utils/apiAuth";
import { notify, notifyAdmins } from "@/lib/notifications";
import { getSettingsSafe } from "@/lib/settings";
import { handleApiError } from "@/utils/api-helpers";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody, parseSearchParams, routeIdSchema } from "@/lib/security/validation";
import { withRateLimitHeaders } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/logger";

const querySchema = z.object({
    postId: routeIdSchema.optional(),
    mine: z.enum(["0", "1"]).optional(),
});

const commentSchema = z.object({
    content: z.string().trim().min(1, "Write a comment first").max(4_000),
    postId: routeIdSchema,
    parentId: routeIdSchema.nullish(),
});

const MAX_LISTED_COMMENTS = 200;

export async function GET(req: AuthenticatedRequest) {
    const limit = await rateLimitGuard(req, "read.public");
    if (limit.response) return limit.response;

    try {
        const query = parseSearchParams(req, querySchema);
        if (!query.ok) return query.response;

        const { postId, mine } = query.data;
        const wantsMine = mine === "1";

        if (!postId && !wantsMine) {
            return NextResponse.json(
                { error: "Post ID is required.", code: "VALIDATION" },
                { status: 400 },
            );
        }

        if (wantsMine) {
            const authError = await authenticateAPI(req);
            if (authError) return authError;

            const comments = await prisma.comment.findMany({
                where: { userId: req.user!.id },
                orderBy: { createdAt: "desc" },
                take: MAX_LISTED_COMMENTS,
                include: {
                    post: { select: { id: true, title: true, slug: true } },
                },
            });
            return NextResponse.json(
                comments.map((comment) => ({
                    ...comment,
                    createdAt: comment.createdAt.toISOString(),
                    updatedAt: comment.updatedAt.toISOString(),
                })),
                { status: 200 },
            );
        }

        // Public discussions only show approved comments; pending ones stay in
        // the moderation queue until an editor decides.
        const comments = await prisma.comment.findMany({
            where: { postId: postId!, approved: true, parentId: null },
            take: MAX_LISTED_COMMENTS,
            include: {
                user: { select: { firstName: true, lastName: true, profilePic: true } },
                replies: {
                    where: { approved: true },
                    take: 50,
                    include: {
                        user: { select: { firstName: true, lastName: true, profilePic: true } },
                    },
                    orderBy: { createdAt: "asc" },
                },
            },
            orderBy: { createdAt: "desc" },
        });

        return NextResponse.json(comments, { status: 200 });
    } catch (error) {
        return handleApiError(error, "comments.list");
    }
}

export async function POST(req: AuthenticatedRequest) {
    const authError = await authenticateAPI(req);
    if (authError) return authError;

    const limit = await rateLimitGuard(req, "comment", {
        userId: req.user!.id,
    });
    if (limit.response) return limit.response;

    const parsed = await parseJsonBody(req, commentSchema, {
        maxBytes: 16 * 1024,
        requestId: limit.context.requestId,
    });
    if (!parsed.ok) return parsed.response;

    const { content, postId, parentId } = parsed.data;

    try {
        const settings = await getSettingsSafe();
        const approved = !settings.commentsRequireApproval;

        const post = await prisma.post.findUnique({
            where: { id: postId },
            select: { id: true, slug: true, published: true },
        });
        if (!post || !post.published) {
            return NextResponse.json(
                { error: "Post not found.", code: "NOT_FOUND" },
                { status: 404 },
            );
        }

        // A reply must target a comment on the same article.
        const parent = parentId
            ? await prisma.comment.findUnique({
                  where: { id: parentId },
                  select: { id: true, postId: true, userId: true },
              })
            : null;

        if (parentId && (!parent || parent.postId !== postId)) {
            return NextResponse.json(
                { error: "That comment no longer exists.", code: "NOT_FOUND" },
                { status: 404 },
            );
        }

        // The commenter is always the authenticated user — never from the client.
        const newComment = await prisma.comment.create({
            data: {
                content,
                postId,
                userId: req.user!.id,
                parentId: parent?.id ?? null,
                approved,
            },
        });

        if (!approved) {
            await notifyAdmins({
                type: "SYSTEM",
                title: "A comment is waiting for moderation",
                body: content.slice(0, 160),
                href: "/dashboard/comments",
            });
        }

        // Replies notify the person being answered — a real event, never a
        // fabricated inbox entry.
        if (parent?.userId && parent.userId !== req.user!.id) {
            await notify({
                userId: parent.userId,
                type: "COMMENT_REPLY",
                title: "Someone replied to your comment",
                body: content.slice(0, 160),
                href: post.slug ? `/post/${post.slug}` : undefined,
            });
        }

        securityLog.info("comments.create", {
            ...limit.context,
            userId: req.user!.id,
            postId,
        });

        const response = NextResponse.json(newComment, { status: 201 });
        return withRateLimitHeaders(response, limit.snapshot);
    } catch (error) {
        securityLog.failure("comments.create", {
            ...limit.context,
            userId: req.user!.id,
            message: error instanceof Error ? error.message : String(error),
        });
        return handleApiError(error, "comments.create");
    }
}
