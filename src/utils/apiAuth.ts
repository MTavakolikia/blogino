import { NextRequest, NextResponse } from "next/server";

import { prisma } from "./prisma";
import { isDatabaseUnavailableError } from "./db-errors";
import { getRequestContext } from "@/lib/security/guard";
import { securityLog } from "@/lib/security/logger";
import {
    sessionMatchesPassword,
    verifySessionToken,
} from "@/lib/security/session";
import { unauthenticated, forbidden } from "@/lib/security/errors";

export interface AuthenticatedRequest extends NextRequest {
    user?: {
        id: string;
        email: string;
        role: string;
    };
}

/**
 * Verifies the session cookie and (optionally) the caller's role.
 *
 * Returns a ready-made error response, or `null` when the request may proceed
 * with `request.user` populated. The user is re-read from the database on
 * every call, so a deactivated account, a changed role, or a password reset
 * takes effect immediately instead of waiting for the token to expire.
 */
export async function authenticateAPI(
    request: AuthenticatedRequest,
    requiredRoles?: string[],
) {
    const context = getRequestContext(request);

    try {
        const token = request.cookies.get("auth_token")?.value;

        if (!token) {
            securityLog.denied("auth.missing_token", context);
            return unauthenticated(context.requestId);
        }

        const claims = verifySessionToken(token);

        if (!claims) {
            securityLog.denied("auth.invalid_token", context);
            return unauthenticated(context.requestId);
        }

        const user = await prisma.user.findUnique({
            where: { id: claims.id },
            select: {
                id: true,
                role: true,
                email: true,
                active: true,
                password: true,
            },
        });

        if (!user) {
            securityLog.denied("auth.unknown_user", context);
            return unauthenticated(context.requestId);
        }

        if (!sessionMatchesPassword(claims, user.password)) {
            // The password changed after this token was issued.
            securityLog.denied("auth.stale_session", {
                ...context,
                userId: user.id,
            });
            return unauthenticated(context.requestId);
        }

        if (!user.active) {
            securityLog.denied("auth.inactive_account", {
                ...context,
                userId: user.id,
            });
            return NextResponse.json(
                {
                    error: "This account has been deactivated.",
                    code: "ACCOUNT_INACTIVE",
                    requestId: context.requestId,
                },
                { status: 403 },
            );
        }

        if (requiredRoles && !requiredRoles.includes(user.role)) {
            securityLog.denied("auth.role_required", {
                ...context,
                userId: user.id,
                requiredRoles,
                role: user.role,
            });
            return forbidden(context.requestId);
        }

        request.user = { id: user.id, role: user.role, email: user.email };
        return null;
    } catch (error) {
        securityLog.failure("auth.verify", {
            ...context,
            message: error instanceof Error ? error.message : String(error),
        });

        if (isDatabaseUnavailableError(error)) {
            return NextResponse.json(
                {
                    error: "The service is temporarily unavailable.",
                    code: "SERVICE_UNAVAILABLE",
                    requestId: context.requestId,
                },
                { status: 503 },
            );
        }

        return unauthenticated(context.requestId);
    }
}

export const currentUser = async (request: AuthenticatedRequest) => {
    try {
        const token = request.cookies.get("auth_token")?.value;
        if (!token) return null;

        const claims = verifySessionToken(token);
        if (!claims) return null;

        const user = await prisma.user.findUnique({
            where: { id: claims.id },
            select: {
                id: true,
                email: true,
                role: true,
                active: true,
                password: true,
            },
        });

        if (!user || !user.active) return null;
        if (!sessionMatchesPassword(claims, user.password)) return null;

        return { id: user.id, email: user.email, role: user.role };
    } catch (error) {
        console.error("[api] currentUser failed", error);
        return null;
    }
};
