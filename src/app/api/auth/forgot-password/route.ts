import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/utils/prisma";
import { isDatabaseUnavailableError } from "@/utils/db-errors";
import { createResetToken, RESET_TOKEN_TTL_MS } from "@/lib/reset-token";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody } from "@/lib/security/validation";
import { withRateLimitHeaders } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/logger";

const schema = z.object({
    email: z.string().trim().toLowerCase().email().max(254),
});

/**
 * Starts a password reset.
 *
 * The response is always the same whether or not the address is registered —
 * this endpoint must not be usable to enumerate accounts. The reset token is
 * single-use, stored hashed and expires after one hour.
 *
 * No email provider is configured in this project. In development the link is
 * returned so the flow can be completed; in production the token is never
 * logged or returned (that would leak account-recovery credentials into logs).
 */
export async function POST(request: Request) {
    const parsed = await parseJsonBody(request, schema, {
        maxBytes: 8 * 1024,
    });

    if (!parsed.ok) return parsed.response;

    const email = parsed.data.email;

    const limit = await rateLimitGuard(request, "auth.forgot-password", { email });
    if (limit.response) return limit.response;

    const genericResponse: {
        ok: boolean;
        message: string;
        devResetUrl?: string;
    } = {
        ok: true,
        message:
            "If an account exists for that email, we’ve prepared a reset link.",
    };

    try {
        const user = await prisma.user.findUnique({ where: { email } });

        if (user && user.active) {
            const { token, hash } = createResetToken();

            await prisma.user.update({
                where: { id: user.id },
                data: {
                    resetToken: hash,
                    resetTokenExpiry: new Date(Date.now() + RESET_TOKEN_TTL_MS),
                },
            });

            if (process.env.NODE_ENV !== "production") {
                const resetUrl = new URL("/reset-password", new URL(request.url).origin);
                resetUrl.searchParams.set("token", token);
                genericResponse.devResetUrl = resetUrl.toString();

                // Development-only convenience; the token must never reach
                // production logs.
                console.info(
                    `[auth/forgot-password] development reset link for user ${user.id}: ${resetUrl.toString()}`,
                );
            } else {
                securityLog.info("auth.reset_requested", {
                    ...limit.context,
                    userId: user.id,
                });
            }
        }

        const response = NextResponse.json(genericResponse);
        return withRateLimitHeaders(response, limit.snapshot);
    } catch (error) {
        securityLog.failure("auth.forgot_password", {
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
                error: "Something went wrong on our side.",
                code: "SERVER_ERROR",
                requestId: limit.context.requestId,
            },
            { status: 500 },
        );
    }
}
