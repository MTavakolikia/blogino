import { NextResponse } from "next/server";
import { z } from "zod";

import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { handleApiError } from "@/utils/api-helpers";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody, routeIdSchema } from "@/lib/security/validation";
import {
    getUnreadCount,
    listNotifications,
    markAllRead,
    markRead,
} from "@/lib/notifications";

/** Only the signed-in user's own notifications are ever read or changed. */
export async function GET(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request);
        if (authError) return authError;

        const userId = request.user!.id;
        const [notifications, unreadCount] = await Promise.all([
            listNotifications(userId),
            getUnreadCount(userId),
        ]);

        return NextResponse.json({ notifications, unreadCount });
    } catch (error) {
        return handleApiError(error, "notifications.list");
    }
}

const markSchema = z
    .object({
        all: z.literal(true).optional(),
        id: routeIdSchema.optional(),
    })
    .refine((value) => value.all === true || Boolean(value.id), {
        message: "A notification id is required.",
    });

export async function PATCH(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "write", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const parsed = await parseJsonBody(request, markSchema, {
            maxBytes: 4 * 1024,
            requestId: limit.context.requestId,
        });
        if (!parsed.ok) return parsed.response;

        const userId = request.user!.id;
        const body = parsed.data;

        if (body.all === true) {
            const changed = await markAllRead(userId);
            return NextResponse.json({ ok: true, changed });
        }

        const changed = await markRead(userId, body.id!);
        return NextResponse.json({ ok: true, changed });
    } catch (error) {
        return handleApiError(error, "notifications.update");
    }
}
