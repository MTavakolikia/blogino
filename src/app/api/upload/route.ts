import { NextResponse } from "next/server";

import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { handleApiError } from "@/utils/api-helpers";
import { MediaError, storeImage } from "@/lib/media";
import { rateLimitGuard } from "@/lib/security/guard";
import { securityConfig } from "@/lib/security/config";
import { payloadTooLarge } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/logger";

/**
 * Uploads an image through the storage abstraction. Every successful upload
 * records a MediaAsset row, so the media library lists exactly what exists.
 *
 * Validation is layered: authenticated role, per-user/IP rate limit, declared
 * body cap, then magic-byte signature matching in `storeImage`.
 */
export async function POST(request: AuthenticatedRequest) {
    const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
    if (authError) return authError;

    const limit = await rateLimitGuard(request, "upload", {
        userId: request.user!.id,
    });
    if (limit.response) return limit.response;

    try {
        // Reject an oversized multipart body before Node buffers all of it.
        const declared = Number(request.headers.get("content-length") ?? "0");
        if (Number.isFinite(declared) && declared > securityConfig.bodyLimits.upload) {
            securityLog.denied("media.upload_too_large", {
                ...limit.context,
                userId: request.user!.id,
                declared,
            });
            return payloadTooLarge(
                securityConfig.bodyLimits.upload,
                limit.context.requestId,
            );
        }

        const formData = await request.formData();
        const file = formData.get("file");
        const requestedUserId = formData.get("userId");

        if (!(file instanceof File)) {
            return NextResponse.json(
                { error: "No file was provided", code: "VALIDATION" },
                { status: 400 },
            );
        }

        const userId =
            typeof requestedUserId === "string" && requestedUserId
                ? requestedUserId
                : request.user!.id;

        if (userId !== request.user!.id && request.user!.role !== "ADMIN") {
            securityLog.denied("media.upload_foreign_user", {
                ...limit.context,
                userId: request.user!.id,
            });
            return NextResponse.json(
                {
                    error: "You can only upload images for your own profile",
                    code: "FORBIDDEN",
                },
                { status: 403 },
            );
        }

        const stored = await storeImage(file, {
            folder: "profiles",
            uploadedById: request.user!.id,
        });

        securityLog.info("media.upload_success", {
            ...limit.context,
            userId: request.user!.id,
            assetId: stored.assetId,
            size: stored.size,
            mimeType: stored.mimeType,
        });

        return NextResponse.json({
            url: stored.url,
            pathname: stored.pathname,
            provider: stored.provider,
            assetId: stored.assetId,
        });
    } catch (error) {
        if (error instanceof MediaError) {
            const status =
                error.code === "TOO_LARGE"
                    ? 413
                    : error.code === "FORBIDDEN"
                      ? 403
                      : 400;
            securityLog.denied("media.upload_rejected", {
                ...limit.context,
                userId: request.user!.id,
                code: error.code,
            });
            return NextResponse.json(
                { error: error.message, code: error.code },
                { status },
            );
        }
        return handleApiError(error, "media.upload");
    }
}
