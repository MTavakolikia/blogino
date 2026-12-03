import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/utils/prisma";
import { isDatabaseUnavailableError } from "@/utils/db-errors";
import { rateLimit } from "@/lib/rate-limit";
import { createResetToken, RESET_TOKEN_TTL_MS } from "@/lib/reset-token";

const schema = z.object({
    email: z.string().trim().email(),
});

/**
 * Starts a password reset.
 *
 * The response is always the same whether or not the address is registered —
 * this endpoint must not be usable to enumerate accounts. No email provider is
 * configured in this project, so the link is written to the server log; in
 * development it is also returned so the flow can be completed and tested
 * without a mail server. Production never returns it.
 */
export async function POST(request: Request) {
    const ip =
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

    if (!rateLimit(`forgot:${ip}`, 5, 15 * 60 * 1000)) {
        return NextResponse.json(
            { error: "Too many requests.", code: "RATE_LIMITED" },
            { status: 429 },
        );
    }

    const body = await request.json().catch(() => null);
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
        return NextResponse.json(
            { error: "Enter a valid email address.", code: "VALIDATION" },
            { status: 400 },
        );
    }

    const email = parsed.data.email.toLowerCase();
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

            const resetUrl = new URL("/reset-password", new URL(request.url).origin);
            resetUrl.searchParams.set("token", token);

            // No transactional email provider is configured, so the link is
            // recorded server-side instead of pretending an email was sent.
            console.info(
                `[auth/forgot-password] reset link for user ${user.id}: ${resetUrl.toString()}`,
            );

            if (process.env.NODE_ENV !== "production") {
                genericResponse.devResetUrl = resetUrl.toString();
            }
        }

        return NextResponse.json(genericResponse);
    } catch (error) {
        console.error("[auth/forgot-password] failed", error);

        if (isDatabaseUnavailableError(error)) {
            return NextResponse.json(
                {
                    error: "Blogino is temporarily unavailable.",
                    code: "SERVICE_UNAVAILABLE",
                },
                { status: 503 },
            );
        }

        return NextResponse.json(
            { error: "Something went wrong on our side.", code: "SERVER_ERROR" },
            { status: 500 },
        );
    }
}
