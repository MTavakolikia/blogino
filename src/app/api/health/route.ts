import { NextResponse } from "next/server";

import { prisma } from "@/utils/prisma";
import { rateLimitGuard } from "@/lib/security/guard";
import { securityLog } from "@/lib/security/logger";

export const dynamic = "force-dynamic";

/**
 * Liveness/readiness probe for load balancers and uptime checks.
 *
 * Deliberately shallow: it verifies the database answers and returns no
 * version numbers, connection strings or driver messages. A failure returns
 * 503 so a proxy can take the instance out of rotation.
 */
export async function GET(request: Request) {
    const limit = await rateLimitGuard(request, "read.public");
    if (limit.response) return limit.response;

    try {
        await prisma.$queryRaw`SELECT 1`;
        return NextResponse.json(
            { status: "ok" },
            { headers: { "Cache-Control": "no-store" } },
        );
    } catch {
        securityLog.failure("health.database", {
            ...limit.context,
        });
        return NextResponse.json(
            { status: "degraded" },
            { status: 503, headers: { "Cache-Control": "no-store" } },
        );
    }
}
