import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { prisma } from "@/utils/prisma";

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

export const ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export interface StoredFile {
    url: string;
    pathname: string;
    provider: "local" | "blob";
    name: string;
    mimeType: string;
    size: number;
}

export interface StorageDriver {
    readonly name: "local" | "blob";
    put(file: File, options: { folder: string }): Promise<StoredFile>;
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

function extensionFor(type: string, fallback: string): string {
    const fromType = type.split("/")[1]?.replace("jpeg", "jpg");
    if (fromType) return fromType;
    return path.extname(fallback).replace(".", "") || "bin";
}

const localDriver: StorageDriver = {
    name: "local",

    async put(file, { folder }) {
        const dir = path.join(process.cwd(), "public", "uploads", folder);
        await mkdir(dir, { recursive: true });

        const ext = extensionFor(file.type, file.name);
        const fileName = `${Date.now()}-${randomBytes(4).toString("hex")}-${safeBaseName(
            file.name,
        )}.${ext}`;
        const absolute = path.join(dir, fileName);

        const buffer = Buffer.from(await file.arrayBuffer());
        await writeFile(absolute, buffer);

        const pathname = `uploads/${folder}/${fileName}`;
        return {
            url: `/${pathname}`,
            pathname,
            provider: "local",
            name: fileName,
            mimeType: file.type,
            size: buffer.byteLength,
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

    async put(file, { folder }) {
        // Imported lazily so the SDK never enters a bundle that doesn't use it.
        const { put } = await import("@vercel/blob");
        const ext = extensionFor(file.type, file.name);

        const blob = await put(
            `${folder}/${Date.now()}-${randomBytes(4).toString("hex")}-${safeBaseName(
                file.name,
            )}.${ext}`,
            file,
            { access: "public", addRandomSuffix: true, contentType: file.type },
        );

        return {
            url: blob.url,
            pathname: blob.pathname ?? null,
            provider: "blob",
            name: file.name,
            mimeType: file.type,
            size: file.size,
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
    if (!ALLOWED_IMAGE_TYPES.includes(file.type as AllowedImageType)) {
        throw new MediaError(
            "Only JPEG, PNG, WebP, GIF or AVIF images can be uploaded.",
            "UNSUPPORTED_TYPE",
        );
    }

    if (file.size > MAX_IMAGE_BYTES) {
        throw new MediaError("Images must be 4 MB or smaller.", "TOO_LARGE");
    }

    const storage = getStorage();
    const stored = await storage.put(file, { folder: options.folder });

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
        readonly code: "UNSUPPORTED_TYPE" | "TOO_LARGE" | "FORBIDDEN",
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
