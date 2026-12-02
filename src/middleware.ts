import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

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

export async function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;

    if (PUBLIC_PREFIXES.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
        return NextResponse.next();
    }

    const requiredRoles = requiredRolesFor(pathname);
    if (!requiredRoles) return NextResponse.next();

    const token = request.cookies.get("auth_token")?.value;
    if (!token) return loginRedirect(request);

    try {
        const secret = new TextEncoder().encode(process.env.JWT_SECRET!);
        const { payload } = await jwtVerify(token, secret);
        const decoded = payload as unknown as AuthTokenPayload;

        if (!requiredRoles.includes(decoded.role)) {
            // A signed-in user in the wrong area gets the 403 page, not a
            // login prompt — signing in again would not help.
            const url = new URL("/forbidden", request.url);
            url.searchParams.set("from", pathname);
            return NextResponse.redirect(url);
        }

        // Hand the identity to server components without a second JWT parse.
        const headers = new Headers(request.headers);
        headers.set(
            "x-user",
            JSON.stringify({
                id: decoded.id,
                role: decoded.role,
                email: decoded.email,
            }),
        );

        return NextResponse.next({ request: { headers } });
    } catch (error) {
        console.error("[middleware] invalid auth token", error);
        return loginRedirect(request, "session");
    }
}

export const config = {
    matcher: ["/((?!_next/static|_next/image|favicon.ico|public).*)"],
};
