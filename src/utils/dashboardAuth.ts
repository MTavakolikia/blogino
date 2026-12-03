import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { prisma } from "@/utils/prisma";
import { isDatabaseUnavailableError } from "@/utils/db-errors";
import { serviceUnavailable } from "@/utils/service-unavailable";

type Role = "ADMIN" | "AUTHOR" | "USER";

export interface DashboardUser {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: Role;
    profilePic: string | null;
    active: boolean;
    createdAt: Date;
}

function safeDecode(token: string) {
    try {
        return jwt.verify(token, process.env.JWT_SECRET!) as { id: string };
    } catch {
        return null;
    }
}

/**
 * Server-side optional user lookup for public layouts (navbar, mobile nav).
 * Same JWT verification as getDashboardUser, but returns null instead of
 * redirecting — callers decide what an anonymous visitor may see.
 */
export async function getOptionalUser(): Promise<DashboardUser | null> {
    const cookieStore = await cookies();
    const token = cookieStore.get("auth_token")?.value;
    if (!token) return null;

    const decoded = safeDecode(token);
    if (!decoded) return null;

    try {
        const user = await prisma.user.findUnique({
            where: { id: decoded.id },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                role: true,
                profilePic: true,
                active: true,
                createdAt: true,
            },
        });

        if (!user || !user.active) return null;
        return user;
    } catch (error) {
        // A public page must still render while the database is down.
        if (isDatabaseUnavailableError(error)) {
            console.error("[auth] getOptionalUser: database unavailable", error);
            return null;
        }
        throw error;
    }
}

/**
 * Server-side auth guard for dashboard pages.
 * Verifies the httpOnly `auth_token` JWT, redirects to /login (preserving the
 * destination) when missing/invalid, and to /forbidden when the role doesn't
 * match.
 */
export async function getDashboardUser(requiredRoles?: Role[]): Promise<DashboardUser> {
    const cookieStore = await cookies();
    const token = cookieStore.get("auth_token")?.value;

    if (!token) redirect("/login?next=%2Fdashboard&reason=session");

    const decoded = safeDecode(token);
    if (!decoded) redirect("/login?next=%2Fdashboard&reason=session");

    let user;
    try {
        user = await prisma.user.findUnique({
            where: { id: decoded.id },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                role: true,
                profilePic: true,
                active: true,
                createdAt: true,
            },
        });
    } catch (error) {
        if (isDatabaseUnavailableError(error)) {
            console.error("[auth] getDashboardUser: database unavailable", error);
            // Render the 503 error page rather than a misleading login prompt.
            serviceUnavailable();
        }
        throw error;
    }

    if (!user || !user.active) redirect("/login?next=%2Fdashboard&reason=session");

    if (requiredRoles && !requiredRoles.includes(user.role)) {
        redirect("/forbidden");
    }

    return user;
}
