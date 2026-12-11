/**
 * Image signature ("magic byte") validation.
 *
 * A client controls both `File.type` and the filename, so MIME-only checks let
 * an attacker upload anything with `Content-Type: image/png`. The real file
 * header is the source of truth; the declared type must match it exactly.
 */

export type SupportedImageMime =
    | "image/jpeg"
    | "image/png"
    | "image/webp"
    | "image/gif"
    | "image/avif";

export const SUPPORTED_IMAGE_MIME_TYPES: readonly SupportedImageMime[] = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
];

function ascii(bytes: Uint8Array, start: number, length: number): string {
    let value = "";
    for (let index = 0; index < length; index += 1) {
        const byte = bytes[start + index];
        if (byte === undefined) return "";
        value += String.fromCharCode(byte);
    }
    return value;
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
    if (bytes.length < signature.length) return false;
    return signature.every((byte, index) => bytes[index] === byte);
}

export function detectImageMime(buffer: Uint8Array): SupportedImageMime | null {
    if (startsWith(buffer, [0xff, 0xd8, 0xff])) return "image/jpeg";
    if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
        return "image/png";
    }
    if (startsWith(buffer, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
    if (ascii(buffer, 0, 4) === "RIFF" && ascii(buffer, 8, 4) === "WEBP") {
        return "image/webp";
    }
    if (ascii(buffer, 4, 4) === "ftyp") {
        const brand = ascii(buffer, 8, 4);
        if (brand === "avif" || brand === "avis") return "image/avif";
    }

    return null;
}

export function extensionForImageMime(mime: SupportedImageMime): string {
    switch (mime) {
        case "image/jpeg":
            return "jpg";
        case "image/png":
            return "png";
        case "image/webp":
            return "webp";
        case "image/gif":
            return "gif";
        case "image/avif":
            return "avif";
        default:
            return "bin";
    }
}

export class ImageValidationError extends Error {
    constructor(
        message: string,
        readonly code: "UNSUPPORTED_TYPE" | "TYPE_MISMATCH" | "TOO_LARGE",
    ) {
        super(message);
        this.name = "ImageValidationError";
    }
}

/**
 * Verifies size, declared MIME and real file signature. Returns the detected
 * MIME so the storage layer can choose a server-side extension.
 */
export function validateImageBuffer(
    buffer: Uint8Array,
    declaredType: string,
    maxBytes: number,
): SupportedImageMime {
    if (buffer.byteLength === 0) {
        throw new ImageValidationError("The uploaded file is empty.", "UNSUPPORTED_TYPE");
    }

    if (buffer.byteLength > maxBytes) {
        throw new ImageValidationError(
            `Images must be ${Math.floor(maxBytes / (1024 * 1024))} MB or smaller.`,
            "TOO_LARGE",
        );
    }

    const normalized = declaredType.split(";")[0].trim().toLowerCase();
    const detected = detectImageMime(buffer);

    if (!detected) {
        throw new ImageValidationError(
            "Only JPEG, PNG, WebP, GIF or AVIF images can be uploaded.",
            "UNSUPPORTED_TYPE",
        );
    }

    if (normalized && normalized !== detected) {
        throw new ImageValidationError(
            "The file contents don't match the declared image type.",
            "TYPE_MISMATCH",
        );
    }

    return detected;
}
