import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";

import { prisma } from "@/utils/prisma";
import { isDatabaseUnavailableError } from "@/utils/db-errors";
import { hashPassword, verifyLoginPassword } from "@/utils/auth";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody } from "@/lib/security/validation";
import { withRateLimitHeaders } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/logger";
import {
    sessionCookieOptions,
    signSessionToken,
} from "@/lib/security/session";

const loginSchema = z.object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(1).max(128),
    remember: z.boolean().optional(),
});

/**
 * Signs a user in.
 *
 * Deliberate choices:
 * - wrong email and wrong password return the *same* generic error, and the
 *   unknown-email path verifies against a real dummy hash, so the endpoint
 *   cannot be used to enumerate accounts and timing stays comparable;
 * - deactivated accounts are refused here (the JWT layer also re-checks);
 * - legacy bcrypt hashes are upgraded to Argon2id on the next successful login;
 * - a fresh token is minted on every login (session rotation / fixation
 *   protection) and carries a password fingerprint so a reset revokes it.
 */
export async function POST(req: NextRequest) {
    const cookieStore = await cookies();

    const parsed = await parseJsonBody(req, loginSchema, {
        maxBytes: 16 * 1024,
    });

    if (!parsed.ok) return parsed.response;

    const { email, password, remember } = parsed.data;

    const limit = await rateLimitGuard(req, "auth.login", { email });
    if (limit.response) return limit.response;

    const requestId = limit.context.requestId;

    try {
        const user = await prisma.user.findUnique({
            where: { email },
        });

        const verification = await verifyLoginPassword(password, user?.password);

        if (!user || !verification.matches) {
            securityLog.denied("auth.login_failed", {
                ...limit.context,
                userId: user?.id,
            });
            const response = NextResponse.json(
                {
                    error: "That email and password don't match.",
                    code: "INVALID_CREDENTIALS",
                    requestId,
                },
                { status: 401 },
            );
            return withRateLimitHeaders(response, limit.snapshot);
        }

        if (!user.active) {
            securityLog.denied("auth.login_inactive", {
                ...limit.context,
                userId: user.id,
            });
            const response = NextResponse.json(
                {
                    error: "This account has been deactivated.",
                    code: "INACTIVE",
                    requestId,
                },
                { status: 403 },
            );
            return withRateLimitHeaders(response, limit.snapshot);
        }

        // Transparent upgrade: new sessions use Argon2id even for an account
        // created before the migration.
        const passwordHash = verification.needsRehash
            ? await hashPassword(password)
            : user.password;

        if (verification.needsRehash) {
            await prisma.user.update({
                where: { id: user.id },
                data: { password: passwordHash },
            });
        }

        const token = signSessionToken(
            {
                id: user.id,
                email: user.email,
                role: user.role,
                password: passwordHash,
            },
            { remember: remember === true },
        );

        cookieStore.set(
            "auth_token",
            token,
            sessionCookieOptions(remember === true),
        );

        securityLog.info("auth.login_success", {
            ...limit.context,
            userId: user.id,
            role: user.role,
        });

        const response = NextResponse.json({
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            role: user.role,
            profilePic: user.profilePic,
        });
        return withRateLimitHeaders(response, limit.snapshot);
    } catch (error) {
        securityLog.failure("auth.login", {
            ...limit.context,
            message: error instanceof Error ? error.message : String(error),
        });

        if (isDatabaseUnavailableError(error)) {
            return NextResponse.json(
                {
                    error: "Blogino is temporarily unavailable.",
                    code: "SERVICE_UNAVAILABLE",
                    requestId,
                },
                { status: 503 },
            );
        }

        return NextResponse.json(
            {
                error: "Something went wrong on our side.",
                code: "SERVER_ERROR",
                requestId,
            },
            { status: 500 },
        );
    }
}
