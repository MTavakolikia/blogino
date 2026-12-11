import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { apiError, handleApiError, optionalString } from "@/utils/api-helpers";
import { logAudit } from "@/lib/audit";
import { purgeUser } from "@/utils/purgeUser";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseRouteId, readJsonValue } from "@/lib/security/validation";

const ROLES = ["ADMIN", "AUTHOR", "USER"] as const;

type Params = { params: Promise<{ id: string }> };

/** Self or admin. Returns 404 for other people's profiles — no PII leak. */
export async function GET(request: AuthenticatedRequest, { params }: Params) {
    try {
        const authError = await authenticateAPI(request);
        if (authError) return authError;

        const { id: rawId } = await params;
        const id = parseRouteId(rawId);
        if (!id) {
            return apiError("That profile doesn't exist.", 404, "NOT_FOUND");
        }

        const isAdmin = request.user!.role === "ADMIN";

        if (!isAdmin && request.user!.id !== id) {
            return apiError("That profile doesn't exist.", 404, "NOT_FOUND");
        }

        const user = await prisma.user.findUnique({
            where: { id },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                role: true,
                active: true,
                bio: true,
                profilePic: true,
                createdAt: true,
                _count: { select: { posts: true, comments: true, likes: true } },
            },
        });

        if (!user) return apiError("That profile doesn't exist.", 404, "NOT_FOUND");

        return NextResponse.json({
            ...user,
            createdAt: user.createdAt.toISOString(),
        });
    } catch (error) {
        return handleApiError(error, "users.get");
    }
}

/**
 * Updates a user.
 *
 * - anyone may edit their own name, bio and avatar;
 * - only an admin may change a role or activate/deactivate an account;
 * - nobody may change their own role through this endpoint (that requires a
 *   second administrator), and the last remaining admin can never be demoted
 *   or deactivated.
 */
export async function PATCH(request: AuthenticatedRequest, { params }: Params) {
    try {
        const authError = await authenticateAPI(request);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "write", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const { id: rawId } = await params;
        const id = parseRouteId(rawId);
        if (!id) return apiError("That user doesn't exist.", 404, "NOT_FOUND");

        const isSelf = request.user!.id === id;
        const isAdmin = request.user!.role === "ADMIN";

        if (!isSelf && !isAdmin) {
            return apiError("You can only edit your own profile.", 403, "FORBIDDEN");
        }

        const target = await prisma.user.findUnique({
            where: { id },
            select: { id: true, role: true, active: true, email: true },
        });

        if (!target) return apiError("That user doesn't exist.", 404, "NOT_FOUND");

        const parsedBody = await readJsonValue(request, {
            maxBytes: 32 * 1024,
            requestId: limit.context.requestId,
        });
        if (!parsedBody.ok) return parsedBody.response;

        const body = parsedBody.value;
        if (!body || typeof body !== "object") {
            return apiError("We couldn't read that request.", 400, "VALIDATION");
        }

        const payload = body as Record<string, unknown>;
        const data: Record<string, unknown> = {};

        // Profile fields — self or admin.
        if (typeof payload.firstName === "string") {
            const value = payload.firstName.trim();
            if (!value) return apiError("First name can't be empty.", 400, "VALIDATION");
            data.firstName = value.slice(0, 80);
        }

        if (typeof payload.lastName === "string") {
            const value = payload.lastName.trim();
            if (!value) return apiError("Last name can't be empty.", 400, "VALIDATION");
            data.lastName = value.slice(0, 80);
        }

        if ("bio" in payload) data.bio = optionalString(payload.bio, 600);
        if ("profilePic" in payload) data.profilePic = optionalString(payload.profilePic, 500);

        if (typeof payload.email === "string") {
            const email = payload.email.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return apiError("Enter a valid email address.", 400, "VALIDATION");
            }
            if (email !== target.email) {
                const clash = await prisma.user.findUnique({ where: { email } });
                if (clash) {
                    return apiError(
                        "Another account already uses that email.",
                        409,
                        "USER_EXISTS",
                    );
                }
                data.email = email;
            }
        }

        // Privileged fields — admin only, never on yourself.
        if ("role" in payload) {
            if (!isAdmin) {
                return apiError("Only an administrator can change roles.", 403, "FORBIDDEN");
            }
            if (isSelf) {
                return apiError(
                    "You can't change your own role. Ask another administrator.",
                    403,
                    "SELF_ROLE_CHANGE",
                );
            }

            const role = payload.role;
            if (typeof role !== "string" || !(ROLES as readonly string[]).includes(role)) {
                return apiError("That role doesn't exist.", 400, "VALIDATION");
            }

            if (target.role === "ADMIN" && role !== "ADMIN") {
                const admins = await prisma.user.count({
                    where: { role: "ADMIN", active: true },
                });
                if (admins <= 1) {
                    return apiError(
                        "This is the last administrator. Promote someone else first.",
                        409,
                        "LAST_ADMIN",
                    );
                }
            }

            data.role = role;
        }

        if ("active" in payload) {
            if (!isAdmin) {
                return apiError(
                    "Only an administrator can activate or deactivate accounts.",
                    403,
                    "FORBIDDEN",
                );
            }
            if (isSelf) {
                return apiError(
                    "You can't deactivate your own account.",
                    403,
                    "SELF_DEACTIVATE",
                );
            }

            const active = payload.active === true || payload.active === "true";
            if (!active && target.role === "ADMIN") {
                const admins = await prisma.user.count({
                    where: { role: "ADMIN", active: true },
                });
                if (admins <= 1) {
                    return apiError(
                        "The last administrator can't be deactivated.",
                        409,
                        "LAST_ADMIN",
                    );
                }
            }

            data.active = active;
        }

        if (Object.keys(data).length === 0) {
            return apiError("Nothing to update.", 400, "VALIDATION");
        }

        const user = await prisma.user.update({
            where: { id },
            data,
            select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                role: true,
                active: true,
                bio: true,
                profilePic: true,
                updatedAt: true,
            },
        });

        if (data.role) {
            await logAudit({
                actionById: request.user!.id,
                actionType: "ROLE_CHANGE",
                details: `Changed ${user.email} from ${target.role} to ${String(data.role)}`,
                userId: id,
                metadata: { from: target.role, to: data.role },
            });
        } else if ("active" in data) {
            await logAudit({
                actionById: request.user!.id,
                actionType: "UPDATE",
                details: `${data.active ? "Reactivated" : "Deactivated"} ${user.email}`,
                userId: id,
            });
        }

        return NextResponse.json(user);
    } catch (error) {
        return handleApiError(error, "users.update");
    }
}

/** Admin-only deletion. Self-deletion and last-admin deletion are refused. */
export async function DELETE(request: AuthenticatedRequest, { params }: Params) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN"]);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "sensitive", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const { id: rawId } = await params;
        const id = parseRouteId(rawId);
        if (!id) return apiError("That user doesn't exist.", 404, "NOT_FOUND");

        if (id === request.user!.id) {
            return apiError(
                "You can't delete your own account while signed in.",
                400,
                "SELF_DELETE",
            );
        }

        const target = await prisma.user.findUnique({
            where: { id },
            select: { id: true, email: true, role: true, active: true },
        });

        if (!target) return apiError("That user doesn't exist.", 404, "NOT_FOUND");

        if (target.role === "ADMIN" && target.active) {
            const admins = await prisma.user.count({
                where: { role: "ADMIN", active: true },
            });
            if (admins <= 1) {
                return apiError(
                    "The last administrator can't be removed.",
                    409,
                    "LAST_ADMIN",
                );
            }
        }

        // FK-safe purge: the user's articles and their child rows go with them.
        await purgeUser(id);

        await logAudit({
            actionById: request.user!.id,
            actionType: "DELETE",
            details: `Deleted account ${target.email}`,
            userId: target.id,
        });

        return NextResponse.json({ ok: true });
    } catch (error) {
        return handleApiError(error, "users.delete");
    }
}
