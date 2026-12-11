import { NextResponse } from "next/server";
import { z } from "zod";

import { authenticateAPI, type AuthenticatedRequest } from "@/utils/apiAuth";
import { handleApiError } from "@/utils/api-helpers";
import { getSettings, updateSettings } from "@/lib/settings";
import { logAudit } from "@/lib/audit";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody } from "@/lib/security/validation";

/** Only keys the application reads can be persisted. */
const settingsSchema = z.object({
    siteName: z.string().trim().min(2).max(60).optional(),
    siteTagline: z.string().trim().max(120).optional(),
    seoDescription: z.string().trim().max(300).optional(),
    articlesPerPage: z.coerce.number().int().min(1).max(60).optional(),
    commentsRequireApproval: z.boolean().optional(),
    registrationOpen: z.boolean().optional(),
    defaultTheme: z.enum(["light", "dark"]).optional(),
});

export async function GET(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN"]);
        if (authError) return authError;
        return NextResponse.json(await getSettings());
    } catch (error) {
        return handleApiError(error, "settings.get");
    }
}

export async function PATCH(request: AuthenticatedRequest) {
    try {
        const authError = await authenticateAPI(request, ["ADMIN"]);
        if (authError) return authError;

        const limit = await rateLimitGuard(request, "sensitive", {
            userId: request.user!.id,
        });
        if (limit.response) return limit.response;

        const parsed = await parseJsonBody(request, settingsSchema, {
            maxBytes: 16 * 1024,
            requestId: limit.context.requestId,
        });
        if (!parsed.ok) return parsed.response;

        if (Object.keys(parsed.data).length === 0) {
            return NextResponse.json(
                { error: "No settings were provided." },
                { status: 400 },
            );
        }

        const settings = await updateSettings(parsed.data, request.user!.id);

        await logAudit({
            actionById: request.user!.id,
            actionType: "UPDATE",
            details: `Updated site settings: ${Object.keys(parsed.data).join(", ")}`,
            userId: request.user!.id,
            metadata: { keys: Object.keys(parsed.data) },
        });

        return NextResponse.json(settings);
    } catch (error) {
        return handleApiError(error, "settings.update");
    }
}
