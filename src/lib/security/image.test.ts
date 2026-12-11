import { describe, expect, it } from "vitest";

import {
    detectImageMime,
    extensionForImageMime,
    ImageValidationError,
    validateImageBuffer,
} from "./image";

function bytes(...values: number[]): Uint8Array {
    return Uint8Array.from(values);
}

function withPrefix(prefix: number[], length = 32): Uint8Array {
    const buffer = new Uint8Array(length);
    buffer.set(prefix, 0);
    return buffer;
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];
const WEBP = [
    0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
];
const AVIF = [
    0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66,
];

describe("detectImageMime", () => {
    it("detects supported signature types", () => {
        expect(detectImageMime(withPrefix(PNG))).toBe("image/png");
        expect(detectImageMime(withPrefix(JPEG))).toBe("image/jpeg");
        expect(detectImageMime(withPrefix(GIF))).toBe("image/gif");
        expect(detectImageMime(withPrefix(WEBP))).toBe("image/webp");
        expect(detectImageMime(withPrefix(AVIF))).toBe("image/avif");
    });

    it("rejects scripts and plain text", () => {
        const script = new TextEncoder().encode("<script>alert(1)</script>");
        expect(detectImageMime(script)).toBeNull();
        expect(detectImageMime(new TextEncoder().encode("just some text"))).toBeNull();
    });
});

describe("validateImageBuffer", () => {
    it("returns the detected type when the declared type matches", () => {
        expect(validateImageBuffer(withPrefix(PNG), "image/png", 1024)).toBe("image/png");
    });

    it("rejects a declared type that does not match the bytes", () => {
        expect(() =>
            validateImageBuffer(withPrefix(JPEG), "image/png", 1024),
        ).toThrow(ImageValidationError);
    });

    it("rejects an empty file", () => {
        expect(() => validateImageBuffer(bytes(), "image/png", 1024)).toThrow(
            /empty/,
        );
    });

    it("rejects files above the byte cap", () => {
        expect(() => validateImageBuffer(withPrefix(PNG, 2000), "image/png", 1024)).toThrow(
            /smaller/,
        );
    });

    it("rejects an unsupported signature even with an image MIME", () => {
        const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>");
        expect(() => validateImageBuffer(svg, "image/svg+xml", 1024)).toThrow(
            ImageValidationError,
        );
    });

    it("ignores MIME parameters and casing", () => {
        expect(validateImageBuffer(withPrefix(PNG), "IMAGE/PNG; charset=binary", 1024)).toBe(
            "image/png",
        );
    });
});

describe("extensionForImageMime", () => {
    it("maps MIME types to server-chosen extensions", () => {
        expect(extensionForImageMime("image/jpeg")).toBe("jpg");
        expect(extensionForImageMime("image/png")).toBe("png");
        expect(extensionForImageMime("image/webp")).toBe("webp");
        expect(extensionForImageMime("image/gif")).toBe("gif");
        expect(extensionForImageMime("image/avif")).toBe("avif");
    });
});
