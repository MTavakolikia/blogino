import { prisma } from "@/utils/prisma";
import type { ActionType } from "@/generated/prisma/enums";

/**
 * Audit trail for sensitive operations (role changes, deletions, settings).
 * Writing a log entry must never fail the operation it describes, so failures
 * are logged and swallowed.
 */
export async function logAudit(input: {
    actionById: string;
    actionType: ActionType;
    details: string;
    /** The user the action was performed *on*. Defaults to the actor. */
    userId?: string;
    metadata?: Record<string, unknown>;
}): Promise<void> {
    try {
        await prisma.auditLog.create({
            data: {
                actionType: input.actionType,
                details: input.details,
                userId: input.userId ?? input.actionById,
                actionById: input.actionById,
                metadata: input.metadata ? JSON.parse(JSON.stringify(input.metadata)) : undefined,
            },
        });
    } catch (error) {
        console.error("[audit] failed to write entry", error);
    }
}

export async function listAuditLogs(take = 20) {
    return prisma.auditLog.findMany({
        orderBy: { timestamp: "desc" },
        take,
        include: {
            user: { select: { firstName: true, lastName: true } },
            actionBy: { select: { firstName: true, lastName: true } },
        },
    });
}
