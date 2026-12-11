import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { handleApiError } from "@/utils/api-helpers";
import { rateLimitGuard } from "@/lib/security/guard";

export async function GET(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "read.auth", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const views = await prisma.postView.findMany({
            where: { userId: request.user!.id },
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
                id: true,
                createdAt: true,
                post: { select: { id: true, title: true, slug: true } },
            },
        });

        return NextResponse.json(
            views.map((view) => ({
                ...view,
                createdAt: view.createdAt.toISOString(),
            })),
        );
    } catch (error) {
        return handleApiError(error, "reading-history.list");
    }
}

/** Clears only the signed-in user's own history, not view counts or other data. */
export async function DELETE(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "sensitive", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const result = await prisma.postView.deleteMany({
            where: { userId: request.user!.id },
        });
        return NextResponse.json({ ok: true, deleted: result.count });
    } catch (error) {
        return handleApiError(error, "reading-history.clear");
    }
}
