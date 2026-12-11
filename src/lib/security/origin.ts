/**
 * Origin / CSRF enforcement for state-changing requests.
 *
 * Browsers attach `Origin` (and usually `Sec-Fetch-Site`) to every `fetch` and
 * form POST. A request that claims to be a cross-site mutation, or whose
 * `Origin` does not match the host it was sent to, is rejected before any
 * route handler runs. This complements `SameSite=Lax` cookies and does not
 * replace per-route authorization.
 */

import { securityConfig } from "./config";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function normalizeOrigin(value: string): string | null {
    try {
        const url = new URL(value);
        // Opaque origins (`javascript:`, `data:`, `file:`) serialise as "null".
        if (url.origin === "null") return null;
        return url.origin;
    } catch {
        return null;
    }
}

function isLocalHostname(hostname: string): boolean {
    return (
        hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname === "::1" ||
        hostname === "[::1]"
    );
}

/**
 * True when `origin` is this application's own origin.
 *
 * The host comparison uses `Host`/`X-Forwarded-Host` so reverse-proxy and CDN
 * deployments work without hard-coding an origin in every environment, while
 * still rejecting any other site.
 */
export function isTrustedOrigin(
    origin: string | null | undefined,
    headers: Headers,
): boolean {
    if (!origin) return false;

    const normalized = normalizeOrigin(origin);
    if (!normalized) return false;

    const parsed = new URL(normalized);

    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;

    // Explicit deployment allow-list wins.
    if (securityConfig.allowedOrigins.includes(normalized)) return true;

    if (securityConfig.appOrigin) {
        const configured = normalizeOrigin(securityConfig.appOrigin);
        if (configured && configured === normalized) return true;
    }

    const requestHost = (
        headers.get("x-forwarded-host") ??
        headers.get("host") ??
        ""
    )
        .split(",")[0]
        .trim()
        .toLowerCase();

    if (requestHost && parsed.host.toLowerCase() === requestHost) return true;

    // Local development and Playwright: any loopback origin is same-machine.
    if (!securityConfig.isProduction && isLocalHostname(parsed.hostname)) return true;

    return false;
}

export interface OriginCheckResult {
    ok: boolean;
    reason?: "cross-site" | "bad-origin" | "missing-origin";
}

export function checkRequestOrigin(request: {
    method: string;
    headers: Headers;
}): OriginCheckResult {
    if (!securityConfig.csrf.enabled) return { ok: true };
    if (SAFE_METHODS.has(request.method.toUpperCase())) return { ok: true };

    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
        return { ok: false, reason: "cross-site" };
    }

    const origin = request.headers.get("origin");
    if (origin) {
        return isTrustedOrigin(origin, request.headers)
            ? { ok: true }
            : { ok: false, reason: "bad-origin" };
    }

    const referer = request.headers.get("referer");
    if (referer) {
        const refererOrigin = normalizeOrigin(referer);
        return isTrustedOrigin(refererOrigin, request.headers)
            ? { ok: true }
            : { ok: false, reason: "bad-origin" };
    }

    // No browser provenance headers at all. In production a cookie-
    // authenticated mutation is rejected; anonymous/public mutations (which
    // cannot be triggered by a third party with the user's cookies) are
    // controlled by the route's own auth checks.
    if (!securityConfig.csrf.requireOrigin) return { ok: true };

    const hasSessionCookie = (request.headers.get("cookie") ?? "").includes(
        `${securityConfig.session.cookieName}=`,
    );

    return hasSessionCookie
        ? { ok: false, reason: "missing-origin" }
        : { ok: true };
}
