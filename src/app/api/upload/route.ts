import { NextResponse } from "next/server";

import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { handleApiError } from "@/utils/api-helpers";
import { MediaError, storeImage } from "@/lib/media";

/**
 * Uploads an image through the storage abstraction. Every successful upload
 * records a MediaAsset row, so the media library lists exactly what exists.
 */
export async function POST(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
        if (authError) return authError;

        const formData = await request.formData();
        const file = formData.get("file");
        const requestedUserId = formData.get("userId");

        if (!(file instanceof File)) {
            return NextResponse.json({ error: "No file was provided" }, { status: 400 });
        }

        const userId =
            typeof requestedUserId === "string" && requestedUserId
                ? requestedUserId
                : request.user!.id;

        if (userId !== request.user!.id && request.user!.role !== "ADMIN") {
            return NextResponse.json(
                { error: "You can only upload images for your own profile" },
                { status: 403 },
            );
        }

        const stored = await storeImage(file, {
            folder: "profiles",
            uploadedById: request.user!.id,
        });

        return NextResponse.json({
            url: stored.url,
            pathname: stored.pathname,
            provider: stored.provider,
            assetId: stored.assetId,
        });
    } catch (error) {
        if (error instanceof MediaError) {
            const status = error.code === "TOO_LARGE" ? 413 : 400;
            return NextResponse.json({ error: error.message }, { status });
        }
        return handleApiError(error, "media.upload");
    }
}
