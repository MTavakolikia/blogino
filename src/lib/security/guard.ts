/**
 * Thin glue between route handlers and the security primitives.
 *
 * Routes call `rateLimitGuard` first, then authenticate, then validate the
 * body. Keeping the order consistent is what makes limits meaningful: a
 * rejected request never reaches the database.
 */

import { NextResponse } from "next/server";

import {
    rateLimitResponse,
    type RateLimitSnapshot,
} from "./errors";
import { getClientIp } from "./ip";
import { newRequestId, readRequestId, securityLog } from "./logger";
import {
    enforceRateLimit,
    type RateLimitIdentifiers,
    type RateLimitOutcome,
} from "./rate-limit";
import type { RateLimitPolicyName } from "./policies";

export interface RequestContext {
    requestId: string;
    ip: string;
    method: string;
    path: string;
    [key: string]: unknown;
}

export function getRequestContext(request: {
    headers: Headers;
    method: string;
    url: string;
}): RequestContext {
    let path = "unknown";
    try {
        path = new URL(request.url).pathname;
    } catch {
        // Keep the placeholder for malformed URLs.
    }

    return {
        requestId: readRequestId(request.headers) ?? newRequestId(),
        ip: getClientIp(request.headers),
        method: request.method,
        path,
    };
}

export interface RateLimitGuardResult {
    /** Non-null when the request must be answered with 429/503. */
    response: NextResponse | null;
    outcome: RateLimitOutcome;
    snapshot: RateLimitSnapshot;
    context: RequestContext;
}

export async function rateLimitGuard(
    request: { headers: Headers; method: string; url: string },
    policy: RateLimitPolicyName,
    identifiers: RateLimitIdentifiers = {},
): Promise<RateLimitGuardResult> {
    const context = getRequestContext(request);
    const outcome = await enforceRateLimit(request, policy, {
        ...identifiers,
        ip: identifiers.ip ?? context.ip,
    });

    if (!outcome.snapshot.allowed) {
        securityLog.denied("rate_limit", {
            ...context,
            policy: outcome.snapshot.policy,
            failClosed: outcome.failClosed,
        });

        return {
            response: rateLimitResponse(outcome.snapshot, {
                requestId: context.requestId,
                failClosed: outcome.failClosed,
            }),
            outcome,
            snapshot: outcome.snapshot,
            context,
        };
    }

    return {
        response: null,
        outcome,
        snapshot: outcome.snapshot,
        context,
    };
}
