import { prisma } from "@/utils/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";

import { authenticateAPI, AuthenticatedRequest } from "@/utils/apiAuth";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody } from "@/lib/security/validation";

const nameSchema = z.object({
    name: z.string().trim().min(1, "Category name is required").max(80),
});

export async function POST(request: AuthenticatedRequest) {
    const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
    if (authError) return authError;

    const limit = await rateLimitGuard(request, "write", {
        userId: request.user!.id,
    });
    if (limit.response) return limit.response;

    const parsed = await parseJsonBody(request, nameSchema, {
        maxBytes: 4 * 1024,
        requestId: limit.context.requestId,
    });
    if (!parsed.ok) return parsed.response;

    try {
        const existing = await prisma.category.findUnique({
            where: { name: parsed.data.name },
        });
        if (existing) {
            return NextResponse.json(
                { error: "Category already exists", code: "CONFLICT" },
                { status: 409 },
            );
        }

        const category = await prisma.category.create({
            data: { name: parsed.data.name },
        });

        return NextResponse.json(category, { status: 201 });
    } catch (error) {
        console.error("Error creating category:", error);
        return NextResponse.json(
            { error: "Failed to create category", code: "SERVER_ERROR" },
            { status: 500 },
        );
    }
}

export async function GET(request: Request) {
    const limit = await rateLimitGuard(request, "read.public");
    if (limit.response) return limit.response;

    try {
        const categories = await prisma.category.findMany({ take: 500 });

        return NextResponse.json(categories, { status: 200 });
    } catch (error) {
        console.error("Error fetching category:", error);
        return NextResponse.json(
            { error: "Failed to fetch category", code: "SERVER_ERROR" },
            { status: 500 }
        );
    }
}
