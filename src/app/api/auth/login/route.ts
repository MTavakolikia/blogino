import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";

import { prisma } from "@/utils/prisma";
import { isDatabaseUnavailableError } from "@/utils/db-errors";

const SESSION_DAYS = 1;
const REMEMBER_DAYS = 30;

/**
 * Signs a user in.
 *
 * Deliberate choices:
 * - wrong email and wrong password return the *same* generic error, so the
 *   endpoint can't be used to discover which addresses have accounts;
 * - deactivated accounts are refused here (the JWT layer also re-checks);
 * - `remember` decides between a 30-day cookie and a session cookie.
 * Technical failures are logged server-side and answered with a code the UI
 * translates into a friendly sentence — never a raw error.
 */
export async function POST(req: NextRequest) {
    const cookieStore = await cookies();

    let email: unknown;
    let password: unknown;
    let remember: unknown;

    try {
        const body = await req.json();
        email = body?.email;
        password = body?.password;
        remember = body?.remember;
    } catch {
        return NextResponse.json(
            { error: "We couldn't read that request.", code: "VALIDATION" },
            { status: 400 },
        );
    }

    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
        return NextResponse.json(
            { error: "Email and password are required.", code: "VALIDATION" },
            { status: 400 },
        );
    }

    try {
        const user = await prisma.user.findUnique({
            where: { email: email.trim().toLowerCase() },
        });

        // Compare against a dummy hash when the user is missing so the timing
        // of the two failure paths stays comparable.
        const hash =
            user?.password ??
            "$2a$10$CwTycUXWue0Thq9StjUM0uJ8YQnXvJZ8mQm0dQ0p9yZ2fQ6pQ1qQe";
        const matches = await bcrypt.compare(password, hash);

        if (!user || !matches) {
            return NextResponse.json(
                {
                    error: "That email and password don't match.",
                    code: "INVALID_CREDENTIALS",
                },
                { status: 401 },
            );
        }

        if (!user.active) {
            return NextResponse.json(
                {
                    error: "This account has been deactivated.",
                    code: "INACTIVE",
                },
                { status: 403 },
            );
        }

        const days = remember === true ? REMEMBER_DAYS : SESSION_DAYS;
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            process.env.JWT_SECRET!,
            { expiresIn: `${days}d` },
        );

        cookieStore.set("auth_token", token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            // A session cookie (no maxAge) unless the person asked to stay
            // signed in — "remember me" is therefore real, not decorative.
            ...(remember === true
                ? { maxAge: 60 * 60 * 24 * REMEMBER_DAYS }
                : {}),
        });

        return NextResponse.json({
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            role: user.role,
            profilePic: user.profilePic,
        });
    } catch (error) {
        console.error("[auth/login] failed", error);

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
