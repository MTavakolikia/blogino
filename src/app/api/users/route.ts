import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { apiError, getPagination, handleApiError, paginationMeta } from "@/utils/api-helpers";
import { hashPassword } from "@/utils/auth";
import { logAudit } from "@/lib/audit";
import { PASSWORD_MIN_LENGTH } from "@/lib/validators/auth";
import { rateLimitGuard } from "@/lib/security/guard";
import { readJsonValue } from "@/lib/security/validation";

const ROLES = ["ADMIN", "AUTHOR", "USER"] as const;
type RoleValue = (typeof ROLES)[number];

const PUBLIC_FIELDS = {
    id: true,
    firstName: true,
    lastName: true,
    email: true,
    role: true,
    active: true,
    bio: true,
    profilePic: true,
    createdAt: true,
    updatedAt: true,
} as const;

/**
 * Admin user directory: search by name or email, filter by role and status,
 * paginate, and include the counts an administrator actually needs.
 */
export async function GET(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN"]);
        if (authError) return authError;

        const { searchParams } = new URL(request.url);
        const q = searchParams.get("q")?.trim();
        const role = searchParams.get("role");
        const status = searchParams.get("status");
        const sort = searchParams.get("sort");
        const pagination = getPagination(searchParams, { perPage: 20, maxPerPage: 100 });

        const where: Record<string, unknown> = {};

        if (q) {
            where.OR = [
                { firstName: { contains: q, mode: "insensitive" } },
                { lastName: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
            ];
        }

        if (role && (ROLES as readonly string[]).includes(role)) {
            where.role = role as RoleValue;
        }

        if (status === "active") where.active = true;
        if (status === "inactive") where.active = false;

        const orderBy =
            sort === "name"
                ? { firstName: "asc" as const }
                : sort === "oldest"
                    ? { createdAt: "asc" as const }
                    : { createdAt: "desc" as const };

        const [users, total] = await Promise.all([
            prisma.user.findMany({
                where,
                orderBy,
                skip: pagination.skip,
                take: pagination.take,
                select: {
                    ...PUBLIC_FIELDS,
                    _count: { select: { posts: true, comments: true } },
                },
            }),
            prisma.user.count({ where }),
        ]);

        return NextResponse.json({
            users: users.map((user) => ({
                ...user,
                createdAt: user.createdAt.toISOString(),
                updatedAt: user.updatedAt.toISOString(),
                posts: user._count.posts,
                comments: user._count.comments,
            })),
            ...paginationMeta(total, pagination),
        });
    } catch (error) {
        return handleApiError(error, "users.list");
    }
}

/** Creates a user. Admin only; the password is hashed and never returned. */
export async function POST(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN"]);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "sensitive", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const parsedBody = await readJsonValue(request, {
            maxBytes: 32 * 1024,
            requestId: limit.context.requestId,
        });
        if (!parsedBody.ok) return parsedBody.response;

        const body = parsedBody.value;
        if (!body || typeof body !== "object") {
            return apiError("We couldn't read that request.", 400, "VALIDATION");
        }

        const { firstName, lastName, email, password, role, bio, profilePic } = body as Record<
            string,
            unknown
        >;

        if (
            typeof firstName !== "string" ||
            typeof lastName !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            !firstName.trim() ||
            !lastName.trim() ||
            !email.trim() ||
            !password
        ) {
            return apiError(
                "First name, last name, email and a password are required.",
                400,
                "VALIDATION",
            );
        }

        if (password.length < PASSWORD_MIN_LENGTH) {
            return apiError(
                `Passwords must be at least ${PASSWORD_MIN_LENGTH} characters.`,
                400,
                "VALIDATION",
            );
        }

        if (role && !(ROLES as readonly string[]).includes(role as string)) {
            return apiError("That role doesn't exist.", 400, "VALIDATION");
        }

        const normalisedEmail = email.trim().toLowerCase();
        const existing = await prisma.user.findUnique({ where: { email: normalisedEmail } });
        if (existing) {
            return apiError(
                "An account with this email already exists.",
                409,
                "USER_EXISTS",
            );
        }

        const user = await prisma.user.create({
            data: {
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                email: normalisedEmail,
                password: await hashPassword(password),
                role: (role as RoleValue) ?? "USER",
                bio: typeof bio === "string" ? bio.trim() || null : null,
                profilePic: typeof profilePic === "string" ? profilePic || null : null,
            },
            select: PUBLIC_FIELDS,
        });

        await logAudit({
            actionById: request.user!.id,
            actionType: "CREATE",
            details: `Created ${user.role.toLowerCase()} account for ${user.email}`,
            userId: user.id,
        });

        return NextResponse.json(user, { status: 201 });
    } catch (error) {
        return handleApiError(error, "users.create");
    }
}
