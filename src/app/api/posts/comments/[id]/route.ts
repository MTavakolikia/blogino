import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/utils/prisma";
import { authenticateAPI, AuthenticatedRequest } from "@/utils/apiAuth";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody, routeIdSchema } from "@/lib/security/validation";

const mutateSchema = z.object({
    id: routeIdSchema,
    content: z.string().trim().min(1).max(4_000).optional(),
    approved: z.boolean().optional(),
});

const deleteSchema = z.object({
    id: routeIdSchema,
});

async function findOwnedComment(commentId: string, user: { id: string; role: string }) {
    const comment = await prisma.comment.findUnique({ where: { id: commentId } });
    if (!comment) return { comment: null, ok: false };
    const ok = user.role === "ADMIN" || comment.userId === user.id;
    return { comment, ok };
}

export async function PATCH(req: AuthenticatedRequest) {
    const authError = await authenticateAPI(req);
    if (authError) return authError;

    const limit = await rateLimitGuard(req, "comment", {
        userId: req.user!.id,
    });
    if (limit.response) return limit.response;

    const parsed = await parseJsonBody(req, mutateSchema, {
        maxBytes: 16 * 1024,
        requestId: limit.context.requestId,
    });
    if (!parsed.ok) return parsed.response;

    const { id, content, approved } = parsed.data;

    try {
        // Moderation is an explicit, admin-only action — never part of editing.
        if (typeof approved === "boolean") {
            if (req.user!.role !== "ADMIN") {
                return NextResponse.json(
                    { error: "Only an editor can moderate comments.", code: "FORBIDDEN" },
                    { status: 403 },
                );
            }
            const target = await prisma.comment.findUnique({ where: { id } });
            if (!target) {
                return NextResponse.json(
                    { error: "Comment not found.", code: "NOT_FOUND" },
                    { status: 404 },
                );
            }
            const updated = await prisma.comment.update({
                where: { id },
                data: { approved },
            });
            return NextResponse.json(updated, { status: 200 });
        }

        if (!content) {
            return NextResponse.json(
                { error: "Comment ID and text are required.", code: "VALIDATION" },
                { status: 400 },
            );
        }

        const { comment, ok } = await findOwnedComment(id, req.user!);
        if (!comment) {
            return NextResponse.json(
                { error: "Comment not found.", code: "NOT_FOUND" },
                { status: 404 },
            );
        }
        if (!ok) {
            return NextResponse.json(
                { error: "You can only edit your own comments.", code: "FORBIDDEN" },
                { status: 403 },
            );
        }

        const updatedComment = await prisma.comment.update({
            where: { id },
            data: { content },
        });

        return NextResponse.json(updatedComment, { status: 200 });
    } catch (error) {
        console.error("Error updating comment:", error);
        return NextResponse.json(
            { error: "Error updating comment", code: "SERVER_ERROR" },
            { status: 500 },
        );
    }
}

export async function DELETE(req: AuthenticatedRequest) {
    const authError = await authenticateAPI(req);
    if (authError) return authError;

    const limit = await rateLimitGuard(req, "comment", {
        userId: req.user!.id,
    });
    if (limit.response) return limit.response;

    const parsed = await parseJsonBody(req, deleteSchema, {
        maxBytes: 4 * 1024,
        requestId: limit.context.requestId,
    });
    if (!parsed.ok) return parsed.response;

    const { id } = parsed.data;

    try {
        const { comment, ok } = await findOwnedComment(id, req.user!);
        if (!comment) {
            return NextResponse.json(
                { error: "Comment not found.", code: "NOT_FOUND" },
                { status: 404 },
            );
        }
        if (!ok) {
            return NextResponse.json(
                { error: "You can only delete your own comments.", code: "FORBIDDEN" },
                { status: 403 },
            );
        }

        // Delete replies first, then the comment itself.
        await prisma.comment.deleteMany({ where: { parentId: id } });
        await prisma.comment.delete({ where: { id } });

        return NextResponse.json({ message: "Comment deleted." }, { status: 200 });
    } catch (error) {
        console.error("Error deleting comment:", error);
        return NextResponse.json(
            { error: "Error deleting comment", code: "SERVER_ERROR" },
            { status: 500 },
        );
    }
}
