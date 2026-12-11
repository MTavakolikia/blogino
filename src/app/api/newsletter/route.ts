import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/utils/prisma";
import { revalidateTag } from "next/cache";
import { z } from "zod";

import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody } from "@/lib/security/validation";
import { withRateLimitHeaders } from "@/lib/security/errors";
import { handleApiError } from "@/utils/api-helpers";
import { securityLog } from "@/lib/security/logger";

const schema = z.object({
    email: z.string().trim().toLowerCase().email().max(254),
});

/**
 * Subscribe an email to the blog newsletter. Idempotent — resubscribing
 * with the same address keeps a single row.
 */
export async function POST(request: NextRequest) {
    const limit = await rateLimitGuard(request, "newsletter");
    if (limit.response) return limit.response;

    try {
        const parsed = await parseJsonBody(request, schema, {
            maxBytes: 4 * 1024,
            requestId: limit.context.requestId,
        });

        if (!parsed.ok) return parsed.response;

        await prisma.newsletterSubscriber.upsert({
            where: { email: parsed.data.email },
            update: {},
            create: { email: parsed.data.email },
        });

        revalidateTag("newsletter", "max");
        const subscribers = await prisma.newsletterSubscriber.count();

        const response = NextResponse.json({
            message: "You're on the list. One email when the next post ships — nothing else.",
            subscribers,
        });
        return withRateLimitHeaders(response, limit.snapshot);
    } catch (error) {
        securityLog.failure("newsletter.subscribe", {
            ...limit.context,
            message: error instanceof Error ? error.message : String(error),
        });
        return handleApiError(error, "newsletter.subscribe");
    }
}
