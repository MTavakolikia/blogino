import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/utils/prisma";
import { authenticateAPI, AuthenticatedRequest } from "@/utils/apiAuth";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody } from "@/lib/security/validation";

const nameSchema = z.object({
    name: z.string().trim().min(1, "Category name is required").max(80),
});

export async function GET(request: Request) {
    const limit = await rateLimitGuard(request, "read.public");
    if (limit.response) return limit.response;

    try {
        const categories = await prisma.category.findMany({
            orderBy: { name: "asc" },
            take: 500,
            include: {
                _count: {
                    select: {
                        posts: true,
                    },
                },
            },
        });

        return NextResponse.json(categories);
    } catch (error) {
        console.error("Error fetching categories:", error);
        return NextResponse.json(
            { error: "Failed to fetch categories", code: "SERVER_ERROR" },
            { status: 500 }
        );
    }
}

export async function POST(request: AuthenticatedRequest) {
    const authError = await authenticateAPI(request, ["ADMIN", "AUTHOR"]);
    if (authError) return authError;

    const guard = await rateLimitGuard(request, "write", {
        userId: request.user!.id,
    });
    if (guard.response) return guard.response;

    const parsed = await parseJsonBody(request, nameSchema, {
        maxBytes: 4 * 1024,
        requestId: guard.context.requestId,
    });
    if (!parsed.ok) return parsed.response;

    try {
        const { name } = parsed.data;

        const existingCategory = await prisma.category.findUnique({
            where: { name },
        });

        if (existingCategory) {
            return NextResponse.json(
                { error: "Category already exists", code: "CONFLICT" },
                { status: 409 }
            );
        }

        const category = await prisma.category.create({
            data: { name },
            include: {
                _count: {
                    select: {
                        posts: true,
                    },
                },
            },
        });

        return NextResponse.json(category, { status: 201 });
    } catch (error) {
        console.error("Error creating category:", error);
        return NextResponse.json(
            { error: "Failed to create category", code: "SERVER_ERROR" },
            { status: 500 }
        );
    }
}
