import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/utils/prisma";
import { hashPassword } from "@/utils/auth";
import { isDatabaseUnavailableError } from "@/utils/db-errors";
import { PASSWORD_MIN_LENGTH } from "@/lib/validators/auth";
import { hashResetToken } from "@/lib/reset-token";

const schema = z.object({
    token: z.string().min(10),
    password: z
        .string()
        .min(PASSWORD_MIN_LENGTH)
        .regex(/[a-zA-Z]/)
        .regex(/\d/),
});

/**
 * Completes a password reset with a single-use, time-limited token.
 * The token is stored hashed, so a leaked database row can't be replayed.
 */
export async function POST(request: Request) {
    const body = await request.json().catch(() => null);
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
        return NextResponse.json(
            {
                error: `Use at least ${PASSWORD_MIN_LENGTH} characters with a letter and a number.`,
                code: "VALIDATION",
            },
            { status: 400 },
        );
    }

    try {
        const user = await prisma.user.findFirst({
            where: {
                resetToken: hashResetToken(parsed.data.token),
                resetTokenExpiry: { gte: new Date() },
            },
            select: { id: true },
        });

        if (!user) {
            return NextResponse.json(
                {
                    error: "This reset link is no longer valid.",
                    code: "INVALID_TOKEN",
                },
                { status: 400 },
            );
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

        return NextResponse.json({
            ok: true,
            message: "Your password has been updated.",
        });
    } catch (error) {
        console.error("[auth/reset-password] failed", error);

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
            { error: "We couldn't reset that password.", code: "SERVER_ERROR" },
            { status: 500 },
        );
    }
}
