import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { hashPassword } from "@/utils/auth";
import { isDatabaseUnavailableError } from "@/utils/db-errors";
import { registerInputSchema } from "@/lib/validators/auth";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody } from "@/lib/security/validation";
import { withRateLimitHeaders } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/logger";

const MAX_REGISTRATION_BYTES = 16 * 1024;

export async function POST(request: Request) {
    const limit = await rateLimitGuard(request, "auth.register");
    if (limit.response) return limit.response;

    const parsed = await parseJsonBody(request, registerInputSchema, {
        maxBytes: MAX_REGISTRATION_BYTES,
        requestId: limit.context.requestId,
    });

    if (!parsed.ok) return parsed.response;

    try {
        const { firstName, lastName, password } = parsed.data;
        const email = parsed.data.email.trim().toLowerCase();

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            securityLog.denied("auth.register_duplicate", limit.context);
            const response = NextResponse.json(
                {
                    error: "An account with this email already exists.",
                    code: "USER_EXISTS",
                    requestId: limit.context.requestId,
                },
                { status: 409 },
            );
            return withRateLimitHeaders(response, limit.snapshot);
        }

        const hashedPassword = await hashPassword(password);

        const user = await prisma.user.create({
            data: {
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                email,
                password: hashedPassword,
                role: "AUTHOR",
            },
        });

        securityLog.info("auth.register_success", {
            ...limit.context,
            userId: user.id,
        });

        const { password: _password, resetToken: _resetToken, ...publicUser } = user;
        const response = NextResponse.json(publicUser, { status: 201 });
        return withRateLimitHeaders(response, limit.snapshot);
    } catch (error) {
        securityLog.failure("auth.register", {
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
                error: "We couldn't create that account.",
                code: "SERVER_ERROR",
                requestId: limit.context.requestId,
            },
            { status: 500 },
        );
    }
}
