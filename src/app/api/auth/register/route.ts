import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/utils/prisma";
import { hashPassword } from "@/utils/auth";
import { isDatabaseUnavailableError } from "@/utils/db-errors";
import { registerInputSchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => null);
        const parsed = registerInputSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    error: "Please check the details you entered.",
                    code: "VALIDATION",
                    fields: z.flattenError(parsed.error).fieldErrors,
                },
                { status: 400 },
            );
        }

        const { firstName, lastName, password } = parsed.data;
        const email = parsed.data.email.trim().toLowerCase();

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            return NextResponse.json(
                {
                    error: "An account with this email already exists.",
                    code: "USER_EXISTS",
                },
                { status: 409 },
            );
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

        const { password: _password, resetToken: _resetToken, ...publicUser } = user;
        return NextResponse.json(publicUser, { status: 201 });
    } catch (error) {
        console.error("[auth/register] failed", error);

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
            { error: "We couldn't create that account.", code: "SERVER_ERROR" },
            { status: 500 },
        );
    }
}
