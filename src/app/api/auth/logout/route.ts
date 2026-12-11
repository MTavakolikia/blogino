import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";

import { rateLimitGuard } from "@/lib/security/guard";
import { clearSessionCookieOptions } from "@/lib/security/session";
import { securityLog } from "@/lib/security/logger";

export async function POST(request: NextRequest) {
    const limit = await rateLimitGuard(request, "auth.logout");
    if (limit.response) return limit.response;

    (await cookies()).set("auth_token", "", {
        ...clearSessionCookieOptions(),
        maxAge: 0,
    });

    securityLog.info("auth.logout", limit.context);

    return NextResponse.json({ message: "Logout Successfully!" });
}
