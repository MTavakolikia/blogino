/**
 * Request validation helpers.
 *
 * `request.json()` silently buffers an unbounded body into memory — a trivial
 * memory-exhaustion vector. These helpers stream with a hard byte cap, reject
 * non-JSON content types, and return Zod-flattened field errors without ever
 * echoing the raw payload.
 */

import { NextResponse } from "next/server";
import { z } from "zod";

import { securityConfig } from "./config";
import {
    badRequest,
    payloadTooLarge,
    unsupportedMediaType,
    validationError,
} from "./errors";
import { securityLog } from "./logger";

export type ValidationResult<T> =
    | { ok: true; data: T }
    | { ok: false; response: NextResponse };

export interface JsonBodyOptions {
    maxBytes?: number;
    /** Defaults to true for JSON endpoints. */
    requireJsonContentType?: boolean;
    requestId?: string | null;
}

async function readBodyWithLimit(
    request: Request,
    maxBytes: number,
    requestId?: string | null,
): Promise<{ ok: true; text: string } | { ok: false; response: NextResponse }> {
    const declared = request.headers.get("content-length");
    if (declared) {
        const size = Number(declared);
        if (Number.isFinite(size) && size > maxBytes) {
            securityLog.denied("request.body_too_large", { requestId, size, maxBytes });
            return { ok: false, response: payloadTooLarge(maxBytes, requestId) };
        }
    }

    if (!request.body) return { ok: true, text: "" };

    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!value) continue;

            total += value.byteLength;
            if (total > maxBytes) {
                await reader.cancel().catch(() => undefined);
                securityLog.denied("request.body_too_large", { requestId, maxBytes });
                return { ok: false, response: payloadTooLarge(maxBytes, requestId) };
            }

            chunks.push(value);
        }
    } catch (error) {
        securityLog.failure("request.body_read", {
            requestId,
            message: error instanceof Error ? error.message : String(error),
        });
        return { ok: false, response: badRequest("We couldn't read that request.", requestId) };
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
    }

    return { ok: true, text: new TextDecoder().decode(merged) };
}

/**
 * Streams a JSON body with a size cap and validates it against a Zod schema.
 */
export async function parseJsonBody<T>(
    request: Request,
    schema: z.ZodType<T>,
    options: JsonBodyOptions = {},
): Promise<ValidationResult<T>> {
    const maxBytes = options.maxBytes ?? securityConfig.bodyLimits.json;
    const requestId = options.requestId;

    const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
    if (
        options.requireJsonContentType !== false &&
        !contentType.includes("application/json") &&
        !contentType.includes("+json")
    ) {
        securityLog.denied("request.unsupported_content_type", {
            requestId,
            contentType: contentType || "(missing)",
        });
        return {
            ok: false,
            response: unsupportedMediaType(
                "Send this request as JSON.",
                requestId,
            ),
        };
    }

    const raw = await readBodyWithLimit(request, maxBytes, requestId);
    if (!raw.ok) return raw;

    let value: unknown = null;
    if (raw.text.trim()) {
        try {
            value = JSON.parse(raw.text);
        } catch {
            securityLog.denied("request.invalid_json", { requestId });
            return {
                ok: false,
                response: badRequest("We couldn't read that request.", requestId),
            };
        }
    }

    const parsed = schema.safeParse(value);

    if (!parsed.success) {
        const flattened = z.flattenError(parsed.error);
        return {
            ok: false,
            response: validationError(flattened.fieldErrors, undefined, requestId),
        };
    }

    return { ok: true, data: parsed.data };
}

/**
 * Size-limited JSON reader for handlers that validate fields manually.
 * Prefer `parseJsonBody` with a Zod schema for anything new.
 */
export async function readJsonValue(
    request: Request,
    options: JsonBodyOptions = {},
): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
    const maxBytes = options.maxBytes ?? securityConfig.bodyLimits.json;
    const raw = await readBodyWithLimit(request, maxBytes, options.requestId);
    if (!raw.ok) return raw;

    if (!raw.text.trim()) return { ok: true, value: null };

    try {
        return { ok: true, value: JSON.parse(raw.text) };
    } catch {
        securityLog.denied("request.invalid_json", {
            requestId: options.requestId,
        });
        return {
            ok: false,
            response: badRequest("We couldn't read that request.", options.requestId),
        };
    }
}

/**
 * Validates query-string parameters. Unknown keys are stripped by Zod's
 * default object behaviour, so a client cannot smuggle an extra filter in.
 */
export function parseSearchParams<T>(
    request: { url: string },
    schema: z.ZodType<T>,
): ValidationResult<T> {
    let searchParams: URLSearchParams;
    try {
        searchParams = new URL(request.url).searchParams;
    } catch {
        return { ok: false, response: badRequest() };
    }

    const record: Record<string, string> = {};
    for (const [key, value] of searchParams.entries()) {
        if (!(key in record)) record[key] = value;
    }

    const parsed = schema.safeParse(record);
    if (!parsed.success) {
        const flattened = z.flattenError(parsed.error);
        return {
            ok: false,
            response: validationError(flattened.fieldErrors),
        };
    }

    return { ok: true, data: parsed.data };
}

/** Route params must be opaque identifiers, never paths or query fragments. */
export const routeIdSchema = z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, "Invalid identifier");

export function parseRouteId(value: unknown): string | null {
    const parsed = routeIdSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
}

/** Common bounded string used by comment/body schemas. */
export const boundedText = (max: number, min = 1) =>
    z.string().trim().min(min).max(max);
