import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { authenticateAPI, AuthenticatedRequest } from "@/utils/apiAuth";

const MAX_FILE_SIZE = 4 * 1024 * 1024; // Vercel's request body limit is 4.5 MB.
const ALLOWED_IMAGE_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
]);

function safeFileName(name: string) {
    const cleaned = name
        .replace(/[^a-zA-Z0-9._-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(-120);

    return cleaned || "image";
}

export async function POST(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request);
        if (authError) return authError;

        // Vercel Blob can authenticate with either the read/write token or, on
        // Vercel, the project's OIDC token combined with the store id.
        const hasBlobCredentials =
            Boolean(process.env.BLOB_READ_WRITE_TOKEN) ||
            Boolean(process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN);

        if (!hasBlobCredentials) {
            return NextResponse.json(
                {
                    error: "File storage is not configured. Set BLOB_READ_WRITE_TOKEN to enable uploads.",
                },
                { status: 500 },
            );
        }

        const formData = await request.formData();
        const file = formData.get("file");
        const requestedUserId = formData.get("userId");

        if (!(file instanceof File)) {
            return NextResponse.json({ error: "No file was provided" }, { status: 400 });
        }

        if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
            return NextResponse.json(
                { error: "Only JPEG, PNG, WebP, GIF or AVIF images are allowed" },
                { status: 400 },
            );
        }

        if (file.size > MAX_FILE_SIZE) {
            return NextResponse.json(
                { error: "The image must be 4 MB or smaller" },
                { status: 413 },
            );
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

        const blob = await put(
            `profiles/${userId}/${Date.now()}-${safeFileName(file.name)}`,
            file,
            {
                access: "public",
                addRandomSuffix: true,
                contentType: file.type,
            },
        );

        return NextResponse.json({ url: blob.url });
    } catch (error) {
        console.error("Error uploading image:", error);
        return NextResponse.json({ error: "Failed to upload image" }, { status: 500 });
    }
}
