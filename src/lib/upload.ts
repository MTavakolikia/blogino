/**
 * Uploads an image to Vercel Blob through the authenticated `/api/upload` route.
 * Returns the public URL of the stored blob.
 */
export async function uploadProfileImage(file: File, userId: string): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("userId", userId);

    const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
    });

    const payload = (await response.json().catch(() => null)) as
        | { url?: string; error?: string }
        | null;

    if (!response.ok || !payload?.url) {
        throw new Error(payload?.error ?? "Image upload failed");
    }

    return payload.url;
}
