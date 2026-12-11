import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/utils/prisma";
import { hashPassword } from "@/utils/auth";
import { isDatabaseUnavailableError } from "@/utils/db-errors";
import { PASSWORD_MIN_LENGTH } from "@/lib/validators/auth";
import { hashResetToken } from "@/lib/reset-token";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody } from "@/lib/security/validation";
import { withRateLimitHeaders } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/logger";

const schema = z.object({
    token: z.string().min(10).max(256),
    password: z
        .string()
        .min(PASSWORD_MIN_LENGTH)
        .max(128)
        .regex(/[a-zA-Z]/)
        .regex(/\d/),
});

/**
 * Completes a password reset with a single-use, time-limited token.
 * The token is stored hashed, so a leaked database row can't be replayed.
 * Changing the password also invalidates every existing session because the
 * session token carries a fingerprint of the old password hash.
 */
export async function POST(request: Request) {
    const limit = await rateLimitGuard(request, "auth.reset-password");
    if (limit.response) return limit.response;

    const parsed = await parseJsonBody(request, schema, {
        maxBytes: 8 * 1024,
        requestId: limit.context.requestId,
    });

    if (!parsed.ok) return parsed.response;

    try {
        const user = await prisma.user.findFirst({
            where: {
                resetToken: hashResetToken(parsed.data.token),
                resetTokenExpiry: { gte: new Date() },
            },
            select: { id: true },
        });

        if (!user) {
            securityLog.denied("auth.reset_invalid_token", limit.context);
            const response = NextResponse.json(
                {
                    error: "This reset link is no longer valid.",
                    code: "INVALID_TOKEN",
                    requestId: limit.context.requestId,
                },
                { status: 400 },
            );
            return withRateLimitHeaders(response, limit.snapshot);
        }

        const hashedPassword = await hashPassword(parsed.data.password);

        await prisma.user.update({
            where: { id: user.id },
            data: {
                password: hashedPassword,
                resetToken: null,
                resetTokenExpiry: null,
            },
        });

        securityLog.info("auth.password_reset", {
            ...limit.context,
            userId: user.id,
        });

        const response = NextResponse.json({
            ok: true,
            message: "Your password has been updated.",
        });
        return withRateLimitHeaders(response, limit.snapshot);
    } catch (error) {
        securityLog.failure("auth.reset_password", {
            ...limit.context,
            message: error instanceof Error ? error.message : String(error),
        });

        if (isDatabaseUnavailableError(error)) {
            return NextResponse.json(
                {
                    error: "Blogino is temporarily unavailable.",
                    code: "SERVICE_UNAVAILABLE",
                    requestId: limit.context.requestId,
                },
                { status: 503 },
            );
        }

        return NextResponse.json(
            {
                error: "We couldn't reset that password.",
                code: "SERVER_ERROR",
                requestId: limit.context.requestId,
            },
            { status: 500 },
        );
    }
}
