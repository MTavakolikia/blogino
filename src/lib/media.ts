import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { prisma } from "@/utils/prisma";
import {
    SUPPORTED_IMAGE_MIME_TYPES,
    extensionForImageMime,
    validateImageBuffer,
    ImageValidationError,
    type SupportedImageMime,
} from "@/lib/security/image";

/**
 * Media storage abstraction.
 *
 * The application talks to a `StorageDriver`; it never imports a provider SDK
 * at the call site. Two drivers ship today:
 *
 * - `blob`  — Vercel Blob, used automatically when credentials exist.
 * - `local` — writes under `public/uploads`, which makes the media library
 *             fully usable offline. It is the fallback, not the production
 *             default.
 *
 * Swapping providers later means adding a driver here, nothing else.
 */

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export const ALLOWED_IMAGE_TYPES = SUPPORTED_IMAGE_MIME_TYPES;

export type AllowedImageType = SupportedImageMime;

export interface StoredFile {
    url: string;
    pathname: string;
    provider: "local" | "blob";
    name: string;
    mimeType: string;
    size: number;
}

export interface UploadInput {
    buffer: Buffer;
    mimeType: SupportedImageMime;
    originalName: string;
}

export interface StorageDriver {
    readonly name: "local" | "blob";
    put(input: UploadInput, options: { folder: string }): Promise<StoredFile>;
    remove(pathname: string | null): Promise<void>;
}

function safeBaseName(name: string): string {
    const cleaned = name
        .replace(/\.[^.]+$/, "")
        .replace(/[^a-zA-Z0-9._-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(-80);

    return cleaned || "image";
}

function safeFolder(folder: string): string {
    const cleaned = folder.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
    return cleaned || "misc";
}

const localDriver: StorageDriver = {
    name: "local",

    async put(input, { folder }) {
        const uploadsRoot = path.join(process.cwd(), "public", "uploads");
        const dir = path.join(uploadsRoot, safeFolder(folder));
        await mkdir(dir, { recursive: true });

        // The extension comes from the *detected* signature, never the
        // client-supplied filename or MIME.
        const ext = extensionForImageMime(input.mimeType);
        const fileName = `${Date.now()}-${randomBytes(4).toString("hex")}-${safeBaseName(
            input.originalName,
        )}.${ext}`;
        const absolute = path.join(dir, fileName);

        // Defensive: the generated name cannot escape, but assert it anyway.
        if (!path.resolve(absolute).startsWith(path.resolve(uploadsRoot) + path.sep)) {
            throw new MediaError("Invalid upload path", "FORBIDDEN");
        }

        await writeFile(absolute, input.buffer);

        const pathname = `uploads/${safeFolder(folder)}/${fileName}`;
        return {
            url: `/${pathname}`,
            pathname,
            provider: "local",
            name: fileName,
            mimeType: input.mimeType,
            size: input.buffer.byteLength,
        };
    },

    async remove(pathname) {
        // Only ever delete inside public/uploads — never a caller-supplied path.
        if (!pathname) return;
        const normalised = pathname.replace(/\\/g, "/");
        if (!normalised.startsWith("uploads/")) return;
        if (normalised.includes("..")) return;

        try {
            await unlink(path.join(process.cwd(), "public", normalised));
        } catch {
            // Already gone is fine.
        }
    },
};

function blobAvailable(): boolean {
    return Boolean(process.env.BLOB_READ_WRITE_TOKEN) ||
        Boolean(process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN);
}

const blobDriver: StorageDriver = {
    name: "blob",

    async put(input, { folder }) {
        // Imported lazily so the SDK never enters a bundle that doesn't use it.
        const { put } = await import("@vercel/blob");
        const ext = extensionForImageMime(input.mimeType);

        const blob = await put(
            `${safeFolder(folder)}/${Date.now()}-${randomBytes(4).toString("hex")}-${safeBaseName(
                input.originalName,
            )}.${ext}`,
            input.buffer,
            { access: "public", addRandomSuffix: true, contentType: input.mimeType },
        );

        return {
            url: blob.url,
            pathname: blob.pathname ?? null,
            provider: "blob",
            name: input.originalName,
            mimeType: input.mimeType,
            size: input.buffer.byteLength,
        };
    },

    async remove(pathname) {
        if (!pathname) return;
        try {
            const { del } = await import("@vercel/blob");
            await del(pathname);
        } catch (error) {
            console.error("[media] failed to delete blob", error);
        }
    },
};

export function getStorage(): StorageDriver {
    return blobAvailable() ? blobDriver : localDriver;
}

/** Human-readable note for the media library about where files are going. */
export function storageMode(): "blob" | "local" {
    return blobAvailable() ? "blob" : "local";
}

export interface UploadResult extends StoredFile {
    assetId: string;
}

/**
 * Stores a file and records it in the media library. Validation happens here
 * as well as in the route, so no caller can bypass the type/size rules.
 */
export async function storeImage(
    file: File,
    options: { folder: string; uploadedById?: string },
): Promise<UploadResult> {
    // Fast rejection before buffering; the real check below uses the bytes.
    if (file.size > MAX_IMAGE_BYTES) {
        throw new MediaError("Images must be 4 MB or smaller.", "TOO_LARGE");
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    let mimeType: SupportedImageMime;
    try {
        mimeType = validateImageBuffer(buffer, file.type, MAX_IMAGE_BYTES);
    } catch (error) {
        if (error instanceof ImageValidationError) {
            throw new MediaError(error.message, error.code);
        }
        throw error;
    }

    const storage = getStorage();
    const stored = await storage.put(
        { buffer, mimeType, originalName: file.name },
        { folder: options.folder },
    );

    const asset = await prisma.mediaAsset.create({
        data: {
            url: stored.url,
            pathname: stored.pathname,
            name: stored.name,
            mimeType: stored.mimeType,
            size: stored.size,
            provider: stored.provider,
            uploadedById: options.uploadedById ?? null,
        },
    });

    return { ...stored, assetId: asset.id };
}

export class MediaError extends Error {
    constructor(
        message: string,
        readonly code:
            | "UNSUPPORTED_TYPE"
            | "TYPE_MISMATCH"
            | "TOO_LARGE"
            | "FORBIDDEN",
    ) {
        super(message);
        this.name = "MediaError";
    }
}

/**
 * Counts how many articles reference an asset, so the library can warn before
 * deleting something that is in use.
 */
export async function countAssetUsage(url: string): Promise<number> {
    const [byImages, byContent] = await Promise.all([
        prisma.post.count({ where: { images: { has: url } } }),
        prisma.post.count({ where: { content: { contains: url } } }),
    ]);

    // A post that both lists the image and embeds it is one usage, not two.
    return Math.max(byImages, byContent);
}
