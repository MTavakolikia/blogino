import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { handleApiError } from "@/utils/api-helpers";

/** Editor-facing comment moderation list. */
export async function GET(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN"]);
        if (authError) return authError;

        const { searchParams } = new URL(request.url);
        const status = searchParams.get("status");
        const q = searchParams.get("q")?.trim();
        const postId = searchParams.get("postId");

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
