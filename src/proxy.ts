import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

import {
    applySecurityHeaders,
    generateNonce,
} from "@/lib/security/headers";
import { csrfRejected } from "@/lib/security/errors";
import { newRequestId, readRequestId, securityLog } from "@/lib/security/logger";
import { checkRequestOrigin } from "@/lib/security/origin";

interface AuthTokenPayload {
    id: string;
    email: string;
    role: string;
}

/**
 * Route → allowed roles. Longest-prefix wins, so `/dashboard/posts/create`
 * can be stricter than `/dashboard/posts`.
 */
const protectedRoutes: Record<string, string[]> = {
    "/dashboard": ["ADMIN", "AUTHOR", "USER"],
    "/dashboard/user-management": ["ADMIN"],
    "/dashboard/comments": ["ADMIN"],
    "/dashboard/review": ["ADMIN"],
    "/dashboard/site-settings": ["ADMIN"],
    "/dashboard/audit": ["ADMIN"],
    "/dashboard/media": ["ADMIN", "AUTHOR"],
    "/dashboard/posts": ["ADMIN", "AUTHOR"],
    "/dashboard/manage-categories": ["ADMIN", "AUTHOR"],
    "/dashboard/analytics": ["ADMIN", "AUTHOR"],
    "/dashboard/seo": ["ADMIN", "AUTHOR"],
    "/dashboard/notifications": ["ADMIN", "AUTHOR", "USER"],
    "/dashboard/my-comments": ["ADMIN", "AUTHOR", "USER"],
    "/dashboard/history": ["ADMIN", "AUTHOR", "USER"],
    "/dashboard/saved-post": ["ADMIN", "AUTHOR", "USER"],
    "/dashboard/liked-post": ["ADMIN", "AUTHOR", "USER"],
    "/dashboard/profile": ["ADMIN", "AUTHOR", "USER"],
    "/dashboard/settings": ["ADMIN", "AUTHOR", "USER"],
};

const PUBLIC_PREFIXES = [
    "/api/auth",
    "/api/posts",
    "/api/categories",
    "/api/newsletter",
    "/login",
    "/register",
    "/forget-password",
    "/forgot-password",
    "/reset-password",
    "/unauthorized",
    "/forbidden",
    "/terms",
    "/privacy",
];

function requiredRolesFor(pathname: string): string[] | null {
    const matches = Object.entries(protectedRoutes)
        .filter(([route]) => pathname === route || pathname.startsWith(`${route}/`))
        .sort((a, b) => b[0].length - a[0].length);

    return matches[0]?.[1] ?? null;
}

function loginRedirect(request: NextRequest, reason?: "session") {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    if (reason) url.searchParams.set("reason", reason);
    return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;
    const requestId = readRequestId(request.headers) ?? newRequestId();
    const isApi = pathname.startsWith("/api/");

    // Correlate every log line with the proxy's request id and expose it to
    // route handlers through a header they can read.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-request-id", requestId);

    // CSRF/origin gate runs before authentication so a cross-site mutation
    // never reaches a handler (or the database).
    const originCheck = checkRequestOrigin(request);
    if (!originCheck.ok) {
        securityLog.denied("csrf", {
            requestId,
            method: request.method,
            path: pathname,
            reason: originCheck.reason,
        });

        const response = isApi
            ? csrfRejected(requestId)
            : new NextResponse("Forbidden", { status: 403 });
        return applySecurityHeaders(response);
    }

    const requiredRoles = requiredRolesFor(pathname);
    const isPublic = PUBLIC_PREFIXES.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`),
    );

    if (requiredRoles && !isPublic) {
        const token = request.cookies.get("auth_token")?.value;
        if (!token) return applySecurityHeaders(loginRedirect(request));

        try {
            const secret = new TextEncoder().encode(process.env.JWT_SECRET ?? "");
            const { payload } = await jwtVerify(token, secret, {
                algorithms: ["HS256"],
            });
            const decoded = payload as unknown as AuthTokenPayload;

            if (!requiredRoles.includes(decoded.role)) {
                // A signed-in user in the wrong area gets the 403 page, not a
                // login prompt — signing in again would not help.
                const url = new URL("/forbidden", request.url);
                url.searchParams.set("from", pathname);
                return applySecurityHeaders(NextResponse.redirect(url));
            }
        } catch {
            securityLog.denied("auth.invalid_token", {
                requestId,
                method: request.method,
                path: pathname,
            });
            return applySecurityHeaders(loginRedirect(request, "session"));
        }
    }

    // A fresh nonce is generated for every document request. Next.js reads it
    // from the request CSP header and stamps it onto its own scripts.
    const nonce = isApi ? undefined : generateNonce();
    if (nonce) {
        requestHeaders.set("x-nonce", nonce);
        requestHeaders.set(
            "content-security-policy",
            `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
        );
    }

    const response = NextResponse.next({
        request: { headers: requestHeaders },
    });

    response.headers.set("x-request-id", requestId);
    if (isApi) {
        response.headers.set("Cache-Control", "private, no-store, max-age=0");
    }

    return applySecurityHeaders(response, nonce);
}

export const config = {
    matcher: ["/((?!_next/static|_next/image|_next/data|favicon.ico|public).*)"],
};
