import { prisma } from "@/utils/prisma";
import type { NotificationType } from "@/generated/prisma/enums";

/**
 * Persisted notifications.
 *
 * A row is only written as the side effect of something that actually
 * happened (a reply, a review decision, a publication). The UI never
 * fabricates an entry, and every mutation re-checks ownership.
 */

export interface NotifyInput {
    userId: string;
    type: NotificationType;
    title: string;
    body?: string | null;
    href?: string | null;
}

/**
 * Creates one notification. Never throws: a failed notification must not break
 * the action that caused it (publishing an article, posting a comment).
 */
export async function notify(input: NotifyInput): Promise<void> {
    try {
        await prisma.notification.create({
            data: {
                userId: input.userId,
                type: input.type,
                title: input.title,
                body: input.body ?? null,
                href: input.href ?? null,
            },
        });
    } catch (error) {
        console.error("[notifications] failed to create", error);
    }
}

/** Sends the same notification to every active administrator. */
export async function notifyAdmins(
    input: Omit<NotifyInput, "userId">,
): Promise<void> {
    try {
        const admins = await prisma.user.findMany({
            where: { role: "ADMIN", active: true },
            select: { id: true },
        });

        if (admins.length === 0) return;

        await prisma.notification.createMany({
            data: admins.map((admin) => ({
                userId: admin.id,
                type: input.type,
                title: input.title,
                body: input.body ?? null,
                href: input.href ?? null,
            })),
        });
    } catch (error) {
        console.error("[notifications] failed to notify admins", error);
    }
}

export async function listNotifications(userId: string, take = 30) {
    return prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take,
    });
}

export async function getUnreadCount(userId: string): Promise<number> {
    return prisma.notification.count({ where: { userId, readAt: null } });
}

export async function markRead(userId: string, id: string): Promise<boolean> {
    const result = await prisma.notification.updateMany({
        where: { id, userId, readAt: null },
        data: { readAt: new Date() },
    });
    return result.count > 0;
}

export async function markAllRead(userId: string): Promise<number> {
    const result = await prisma.notification.updateMany({
        where: { userId, readAt: null },
        data: { readAt: new Date() },
    });
    return result.count;
}
