import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { apiError, handleApiError } from "@/utils/api-helpers";
import { countAssetUsage, getStorage } from "@/lib/media";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseRouteId } from "@/lib/security/validation";

export async function DELETE(
    request: AuthenticatedRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "write", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const { id: rawId } = await params;
        const id = parseRouteId(rawId);
        if (!id) return apiError("That image doesn't exist.", 404, "NOT_FOUND");

        const asset = await prisma.mediaAsset.findUnique({ where: { id } });

        if (!asset) return apiError("That image doesn't exist.", 404, "NOT_FOUND");

        const isOwner = asset.uploadedById === request.user!.id;
        if (!isOwner && request.user!.role !== "ADMIN") {
            return apiError("You can only remove images you uploaded.", 403, "FORBIDDEN");
        }

        const force = new URL(request.url).searchParams.get("force") === "true";
        const usage = await countAssetUsage(asset.url);
        if (usage > 0 && !force) {
            return NextResponse.json(
                {
                    error: `This image is used by ${usage} article${usage === 1 ? "" : "s"}. Remove those references first.`,
                    usage,
                },
                { status: 409 },
            );
        }

        await getStorage().remove(asset.pathname);
        await prisma.mediaAsset.delete({ where: { id } });

        return NextResponse.json({ ok: true });
    } catch (error) {
        return handleApiError(error, "media.delete");
    }
}
