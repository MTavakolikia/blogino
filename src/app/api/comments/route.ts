import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { handleApiError } from "@/utils/api-helpers";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseRouteId } from "@/lib/security/validation";

/** Editor-facing comment moderation list. */
export async function GET(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN"]);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "read.auth", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const { searchParams } = new URL(request.url);
        const status = searchParams.get("status");
        const q = searchParams.get("q")?.trim().slice(0, 100);
        const rawPostId = searchParams.get("postId");
        const postId = rawPostId ? parseRouteId(rawPostId) : null;

        if (rawPostId && !postId) {
            return NextResponse.json(
                { error: "That post doesn't exist.", code: "NOT_FOUND" },
                { status: 404 },
            );
        }

        const where: Record<string, unknown> = {};
        if (status === "pending") where.approved = false;
        if (status === "approved") where.approved = true;
        if (postId) where.postId = postId;
        if (q) where.content = { contains: q, mode: "insensitive" };

        const comments = await prisma.comment.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: 100,
            include: {
                user: { select: { id: true, firstName: true, lastName: true, email: true } },
                post: { select: { id: true, title: true, slug: true } },
            },
        });

        return NextResponse.json(
            comments.map((comment) => ({
                ...comment,
                createdAt: comment.createdAt.toISOString(),
                updatedAt: comment.updatedAt.toISOString(),
            })),
        );
    } catch (error) {
        return handleApiError(error, "comments.moderate");
    }
}
