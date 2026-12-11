import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { prisma } from "@/utils/prisma";
import { isDatabaseUnavailableError } from "@/utils/db-errors";
import { serviceUnavailable } from "@/utils/service-unavailable";
import {
    sessionMatchesPassword,
    verifySessionToken,
} from "@/lib/security/session";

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

const USER_SELECT = {
    id: true,
    firstName: true,
    lastName: true,
    email: true,
    role: true,
    profilePic: true,
    active: true,
    createdAt: true,
    password: true,
} as const;

type UserRow = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: Role;
    profilePic: string | null;
    active: boolean;
    createdAt: Date;
    password: string;
};

function toDashboardUser(row: UserRow): DashboardUser {
    const { password: _password, ...safe } = row;
    return safe;
}

async function readSessionUser(): Promise<DashboardUser | null> {
    const cookieStore = await cookies();
    const token = cookieStore.get("auth_token")?.value;
    if (!token) return null;

    const claims = verifySessionToken(token);
    if (!claims) return null;

    const user = await prisma.user.findUnique({
        where: { id: claims.id },
        select: USER_SELECT,
    });

    if (!user || !user.active) return null;
    if (!sessionMatchesPassword(claims, user.password)) return null;

    return toDashboardUser(user);
}

/**
 * Server-side optional user lookup for public layouts (navbar, mobile nav).
 * Returns null instead of redirecting — callers decide what an anonymous
 * visitor may see.
 */
export async function getOptionalUser(): Promise<DashboardUser | null> {
    try {
        return await readSessionUser();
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
 * Verifies the httpOnly `auth_token` JWT and password fingerprint, redirects
 * to /login (preserving the destination) when missing/invalid, and to
 * /forbidden when the role doesn't match.
 */
export async function getDashboardUser(requiredRoles?: Role[]): Promise<DashboardUser> {
    let user: DashboardUser | null;

    try {
        user = await readSessionUser();
    } catch (error) {
        if (isDatabaseUnavailableError(error)) {
            console.error("[auth] getDashboardUser: database unavailable", error);
            // Render the 503 error page rather than a misleading login prompt.
            serviceUnavailable();
        }
        throw error;
    }

    if (!user) redirect("/login?next=%2Fdashboard&reason=session");

    if (requiredRoles && !requiredRoles.includes(user.role)) {
        redirect("/forbidden");
    }

    return user;
}
