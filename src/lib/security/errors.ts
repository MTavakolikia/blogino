/**
 * Consistent, sanitised HTTP error responses.
 *
 * Server internals (driver messages, stack traces, Redis details) must never
 * reach a client. Every helper here returns the same envelope so the UI can
 * translate safely:
 *
 *   { error: "human sentence", code: "MACHINE_CODE", requestId?: "..." }
 */

import { NextResponse } from "next/server";

export interface ErrorBody {
    error: string;
    code: string;
    requestId?: string;
    fields?: Record<string, string[] | undefined>;
}

export function securityError(
    status: number,
    code: string,
    message: string,
    options: {
        requestId?: string | null;
        fields?: Record<string, string[] | undefined>;
        headers?: HeadersInit;
    } = {},
): NextResponse<ErrorBody> {
    const body: ErrorBody = { error: message, code };
    if (options.requestId) body.requestId = options.requestId;
    if (options.fields) body.fields = options.fields;

    return NextResponse.json(body, {
        status,
        headers: options.headers,
    });
}

export function unauthenticated(requestId?: string | null): NextResponse<ErrorBody> {
    return securityError(
        401,
        "UNAUTHENTICATED",
        "Please sign in to continue.",
        { requestId },
    );
}

export function forbidden(requestId?: string | null): NextResponse<ErrorBody> {
    return securityError(
        403,
        "FORBIDDEN",
        "You don't have permission to do that.",
        { requestId },
    );
}

export function validationError(
    fields?: Record<string, string[] | undefined>,
    message = "Please check the details you entered.",
    requestId?: string | null,
): NextResponse<ErrorBody> {
    return securityError(400, "VALIDATION", message, { fields, requestId });
}

export function badRequest(
    message = "We couldn't read that request.",
    requestId?: string | null,
): NextResponse<ErrorBody> {
    return securityError(400, "BAD_REQUEST", message, { requestId });
}

export function payloadTooLarge(
    limitBytes: number,
    requestId?: string | null,
): NextResponse<ErrorBody> {
    return securityError(
        413,
        "PAYLOAD_TOO_LARGE",
        `That request is too large. The limit is ${Math.floor(limitBytes / 1024)} KB.`,
        { requestId },
    );
}

export function unsupportedMediaType(
    message = "That file type isn't supported.",
    requestId?: string | null,
): NextResponse<ErrorBody> {
    return securityError(415, "UNSUPPORTED_MEDIA_TYPE", message, { requestId });
}

export function serviceUnavailable(
    message = "The service is temporarily unavailable. Please try again shortly.",
    requestId?: string | null,
    retryAfterSeconds = 30,
): NextResponse<ErrorBody> {
    return securityError(503, "SERVICE_UNAVAILABLE", message, {
        requestId,
        headers: { "Retry-After": String(retryAfterSeconds) },
    });
}

export function csrfRejected(requestId?: string | null): NextResponse<ErrorBody> {
    return securityError(
        403,
        "CSRF_REJECTED",
        "This request didn't come from the expected origin.",
        { requestId },
    );
}

export interface RateLimitSnapshot {
    allowed: boolean;
    limit: number;
    remaining: number;
    resetAt: number;
    retryAfterSeconds: number;
    degraded: boolean;
    policy: string;
}

/**
 * Builds a 429 (or, in fail-closed mode, a 503) with the standard metadata
 * headers. No Redis hostnames or key names are included.
 */
export function rateLimitResponse(
    snapshot: RateLimitSnapshot,
    options: { requestId?: string | null; failClosed?: boolean } = {},
): NextResponse<ErrorBody> {
    const headers: Record<string, string> = {
        "Retry-After": String(Math.max(snapshot.retryAfterSeconds, 1)),
        "X-RateLimit-Limit": String(snapshot.limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(Math.ceil(snapshot.resetAt / 1000)),
        "X-RateLimit-Policy": snapshot.policy,
    };

    if (snapshot.degraded) {
        headers["X-RateLimit-Degraded"] = "1";
    }

    if (options.failClosed) {
        return securityError(
            503,
            "RATE_LIMIT_UNAVAILABLE",
            "We couldn't verify request capacity right now. Please try again shortly.",
            { requestId: options.requestId, headers },
        );
    }

    return securityError(
        429,
        "RATE_LIMITED",
        "Too many requests. Please slow down and try again.",
        { requestId: options.requestId, headers },
    );
}

/** Adds the informational rate-limit headers to a successful response. */
export function withRateLimitHeaders(
    response: NextResponse,
    snapshot: RateLimitSnapshot,
): NextResponse {
    response.headers.set("X-RateLimit-Limit", String(snapshot.limit));
    response.headers.set(
        "X-RateLimit-Remaining",
        String(Math.max(snapshot.remaining, 0)),
    );
    response.headers.set(
        "X-RateLimit-Reset",
        String(Math.ceil(snapshot.resetAt / 1000)),
    );
    response.headers.set("X-RateLimit-Policy", snapshot.policy);
    if (snapshot.degraded) response.headers.set("X-RateLimit-Degraded", "1");
    return response;
}
