import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { handleApiError } from "@/utils/api-helpers";
import { storageMode } from "@/lib/media";
import { rateLimitGuard } from "@/lib/security/guard";

/** Lists only assets that were actually stored by the application. */
export async function GET(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "read.auth", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const { searchParams } = new URL(request.url);
        const q = searchParams.get("q")?.trim();

        const assets = await prisma.mediaAsset.findMany({
            where: q
                ? { name: { contains: q, mode: "insensitive" } }
                : undefined,
            orderBy: { createdAt: "desc" },
            take: 100,
            include: {
                uploadedBy: {
                    select: { id: true, firstName: true, lastName: true },
                },
            },
        });

        return NextResponse.json({
            assets: assets.map((asset) => ({
                ...asset,
                createdAt: asset.createdAt.toISOString(),
            })),
            provider: storageMode(),
        });
    } catch (error) {
        return handleApiError(error, "media.list");
    }
}
