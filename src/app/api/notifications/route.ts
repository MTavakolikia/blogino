import { NextResponse } from "next/server";

import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { handleApiError } from "@/utils/api-helpers";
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

export async function PATCH(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request);
        if (authError) return authError;

        const body = await request.json().catch(() => null);
        const userId = request.user!.id;

        if ((body as { all?: unknown } | null)?.all === true) {
            const changed = await markAllRead(userId);
            return NextResponse.json({ ok: true, changed });
        }

        const id = (body as { id?: unknown } | null)?.id;
        if (typeof id !== "string" || !id) {
            return NextResponse.json(
                { error: "A notification id is required." },
                { status: 400 },
            );
        }

        const changed = await markRead(userId, id);
        return NextResponse.json({ ok: true, changed });
    } catch (error) {
        return handleApiError(error, "notifications.update");
    }
}
