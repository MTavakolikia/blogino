import { NextResponse } from "next/server";
import { prisma } from "@/utils/prisma";
import { authenticateAPI, AuthenticatedRequest } from "@/utils/apiAuth";
import { notify, notifyAdmins } from "@/lib/notifications";
import { getSettingsSafe } from "@/lib/settings";
import { handleApiError } from "@/utils/api-helpers";

export async function GET(req: AuthenticatedRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const postId = searchParams.get("postId");
        const mine = searchParams.get("mine") === "1";

        if (!postId && !mine) {
            return NextResponse.json({ error: "Post ID is required." }, { status: 400 });
        }

        if (mine) {
            const authError = await authenticateAPI(req);
            if (authError) return authError;

            const comments = await prisma.comment.findMany({
                where: { userId: req.user!.id },
                orderBy: { createdAt: "desc" },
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
            include: {
                user: { select: { firstName: true, lastName: true, profilePic: true } },
                replies: {
                    where: { approved: true },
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
    try {
        const authError = await authenticateAPI(req);
        if (authError) return authError;

        const { content, postId, parentId } = await req.json();

        if (typeof content !== "string" || !content.trim() || typeof postId !== "string") {
            return NextResponse.json({ error: "Incomplete information." }, { status: 400 });
        }

        const settings = await getSettingsSafe();
        const approved = !settings.commentsRequireApproval;

        const post = await prisma.post.findUnique({ where: { id: postId } });
        if (!post) {
            return NextResponse.json({ error: "Post not found." }, { status: 404 });
        }

        // The commenter is always the authenticated user — never from the client.
        const newComment = await prisma.comment.create({
            data: {
                content,
                postId,
                userId: req.user!.id,
                parentId: parentId || null,
                approved,
            },
        });

        if (!approved) {
            await notifyAdmins({
                type: "SYSTEM",
                title: "A comment is waiting for moderation",
                body: content.trim().slice(0, 160),
                href: "/dashboard/comments",
            });
        }

        // Replies notify the person being answered — a real event, never a
        // fabricated inbox entry.
        if (typeof parentId === "string" && parentId) {
            const parent = await prisma.comment.findUnique({
                where: { id: parentId },
                select: { userId: true },
            });
            if (parent?.userId && parent.userId !== req.user!.id) {
                await notify({
                    userId: parent.userId,
                    type: "COMMENT_REPLY",
                    title: "Someone replied to your comment",
                    body: typeof content === "string" ? content.slice(0, 160) : null,
                    href: post.slug ? `/post/${post.slug}` : undefined,
                });
            }
        }

        return NextResponse.json(newComment, { status: 201 });
    } catch (error) {
        console.error("Error creating comment:", error);
        return NextResponse.json({ error: "An error occurred." }, { status: 500 });
    }
}
