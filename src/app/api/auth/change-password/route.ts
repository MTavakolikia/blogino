import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";

import { prisma } from "@/utils/prisma";
import { hashPassword, verifyPassword } from "@/utils/auth";
import { authenticateAPI, AuthenticatedRequest } from "@/utils/apiAuth";
import { PASSWORD_MIN_LENGTH } from "@/lib/validators/auth";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody } from "@/lib/security/validation";
import { withRateLimitHeaders } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/logger";
import {
    sessionCookieOptions,
    signSessionToken,
} from "@/lib/security/session";

const schema = z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z
        .string()
        .min(PASSWORD_MIN_LENGTH)
        .max(128)
        .regex(/[a-zA-Z]/, "Include at least one letter")
        .regex(/\d/, "Include at least one number"),
});

export async function POST(request: AuthenticatedRequest) {
    const authError = await authenticateAPI(request);
    if (authError) return authError;

    const limit = await rateLimitGuard(request, "auth.change-password", {
        userId: request.user!.id,
    });
    if (limit.response) return limit.response;

    const parsed = await parseJsonBody(request, schema, {
        maxBytes: 8 * 1024,
        requestId: limit.context.requestId,
    });

    if (!parsed.ok) return parsed.response;

    const { currentPassword, newPassword } = parsed.data;

    if (currentPassword === newPassword) {
        return NextResponse.json(
            {
                error: "Choose a password you haven't used here before.",
                code: "VALIDATION",
                requestId: limit.context.requestId,
            },
            { status: 400 },
        );
    }

    try {
        const user = await prisma.user.findUnique({
            where: { id: request.user!.id },
        });

        if (!user) {
            return NextResponse.json(
                {
                    error: "Your account no longer exists.",
                    code: "UNAUTHENTICATED",
                    requestId: limit.context.requestId,
                },
                { status: 401 },
            );
        }

        const isMatch = await verifyPassword(currentPassword, user.password);
        if (!isMatch) {
            securityLog.denied("auth.change_password_bad_current", {
                ...limit.context,
                userId: user.id,
            });
            return NextResponse.json(
                {
                    error: "Current password is incorrect.",
                    code: "INVALID_CREDENTIALS",
                    requestId: limit.context.requestId,
                },
                { status: 401 },
            );
        }

        const hashedPassword = await hashPassword(newPassword);
        await prisma.user.update({
            where: { id: user.id },
            data: { password: hashedPassword },
        });

        // The old token's fingerprint is now stale. Mint a fresh one for this
        // browser so the person who just changed the password stays signed in
        // while every other session is revoked.
        const token = signSessionToken({
            id: user.id,
            email: user.email,
            role: user.role,
            password: hashedPassword,
        });
        (await cookies()).set("auth_token", token, sessionCookieOptions(false));

        securityLog.info("auth.password_changed", {
            ...limit.context,
            userId: user.id,
        });

        const response = NextResponse.json({
            message: "Password updated successfully",
        });
        return withRateLimitHeaders(response, limit.snapshot);
    } catch (error) {
        securityLog.failure("auth.change_password", {
            ...limit.context,
            message: error instanceof Error ? error.message : String(error),
        });
        return NextResponse.json(
            {
                error: "Failed to change password.",
                code: "SERVER_ERROR",
                requestId: limit.context.requestId,
            },
            { status: 500 },
        );
    }
}
