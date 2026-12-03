import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "./prisma";
import { isDatabaseUnavailableError } from "./db-errors";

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
 * every call, so a deactivated account or a changed role takes effect
 * immediately instead of waiting for the token to expire.
 */
export async function authenticateAPI(
    request: AuthenticatedRequest,
    requiredRoles?: string[],
) {
    try {
        const token = request.cookies.get("auth_token")?.value;

        if (!token) {
            return NextResponse.json(
                { error: "Authentication required", code: "UNAUTHENTICATED" },
                { status: 401 },
            );
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
            id: string;
            email: string;
            role: string;
        };

        const user = await prisma.user.findUnique({
            where: { id: decoded.id },
            select: { id: true, role: true, email: true, active: true },
        });

        if (!user) {
            return NextResponse.json(
                { error: "Your account no longer exists", code: "UNAUTHENTICATED" },
                { status: 401 },
            );
        }

        if (!user.active) {
            return NextResponse.json(
                {
                    error: "This account has been deactivated",
                    code: "ACCOUNT_INACTIVE",
                },
                { status: 403 },
            );
        }

        if (requiredRoles && !requiredRoles.includes(user.role)) {
            return NextResponse.json(
                { error: "You don't have permission to do that", code: "FORBIDDEN" },
                { status: 403 },
            );
        }

        request.user = { id: user.id, role: user.role, email: user.email };
        return null;
    } catch (error) {
        console.error("[api] authentication failed", error);

        if (isDatabaseUnavailableError(error)) {
            return NextResponse.json(
                { error: "Service temporarily unavailable", code: "SERVICE_UNAVAILABLE" },
                { status: 503 },
            );
        }

        return NextResponse.json(
            { error: "Invalid authentication", code: "UNAUTHENTICATED" },
            { status: 401 },
        );
    }
}

export const currentUser = async (request: AuthenticatedRequest) => {
    try {
        const token = request.cookies.get("auth_token")?.value;
        if (!token) return null;

        const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { id: string };

        const user = await prisma.user.findUnique({
            where: { id: decoded.id },
            select: { id: true, email: true, role: true, active: true },
        });

        if (!user || !user.active) return null;
        return { id: user.id, email: user.email, role: user.role };
    } catch (err) {
        console.error("[api] currentUser failed", err);
        return null;
    }
};
