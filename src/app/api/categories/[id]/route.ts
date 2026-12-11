import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/utils/prisma";
import { authenticateAPI, AuthenticatedRequest } from "@/utils/apiAuth";
import { rateLimitGuard } from "@/lib/security/guard";
import { parseJsonBody, parseRouteId } from "@/lib/security/validation";

const nameSchema = z.object({
    name: z.string().trim().min(1, "Category name is required").max(80),
});

const CATEGORY_INCLUDE = {
    _count: {
        select: {
            posts: true,
        },
    },
} as const;

export async function GET(
    request: Request,
    {
        params,
    }: {
        params: Promise<{ id: string }>
    }) {
    const limit = await rateLimitGuard(request, "read.public");
    if (limit.response) return limit.response;

    try {
        const { id: rawId } = await params;
        const id = parseRouteId(rawId);
        if (!id) {
            return NextResponse.json(
                { error: "Category not found", code: "NOT_FOUND" },
                { status: 404 }
            );
        }

        const category = await prisma.category.findUnique({
            where: { id },
            include: CATEGORY_INCLUDE,
        });

        if (!category) {
            return NextResponse.json(
                { error: "Category not found", code: "NOT_FOUND" },
                { status: 404 }
            );
        }

        return NextResponse.json(category);
    } catch (error) {
        console.error("Error fetching category:", error);
        return NextResponse.json(
            { error: "Failed to fetch category", code: "SERVER_ERROR" },
            { status: 500 }
        );
    }
}

export async function PATCH(
    request: AuthenticatedRequest,
    {
        params,
    }: {
        params: Promise<{ id: string }>
    }
) {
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
        const { id: rawId } = await params;
        const id = parseRouteId(rawId);
        if (!id) {
            return NextResponse.json(
                { error: "Category not found", code: "NOT_FOUND" },
                { status: 404 }
            );
        }

        const existingCategory = await prisma.category.findUnique({
            where: { id },
        });

        if (!existingCategory) {
            return NextResponse.json(
                { error: "Category not found", code: "NOT_FOUND" },
                { status: 404 }
            );
        }

        // Check if new name already exists
        const nameExists = await prisma.category.findFirst({
            where: {
                name: parsed.data.name,
                NOT: { id },
            },
        });

        if (nameExists) {
            return NextResponse.json(
                { error: "Category name already exists", code: "CONFLICT" },
                { status: 409 }
            );
        }

        const category = await prisma.category.update({
            where: { id },
            data: { name: parsed.data.name },
            include: CATEGORY_INCLUDE,
        });

        return NextResponse.json(category);
    } catch (error) {
        console.error("Error updating category:", error);
        return NextResponse.json(
            { error: "Failed to update category", code: "SERVER_ERROR" },
            { status: 500 }
        );
    }
}

export async function DELETE(
    request: AuthenticatedRequest,
    {
        params,
    }: {
        params: Promise<{ id: string }>
    }
) {
    const authError = await authenticateAPI(request, ["ADMIN"]);
    if (authError) return authError;

    const guard = await rateLimitGuard(request, "sensitive", {
        userId: request.user!.id,
    });
    if (guard.response) return guard.response;

    try {
        const { id: rawId } = await params;
        const id = parseRouteId(rawId);
        if (!id) {
            return NextResponse.json(
                { error: "Category not found", code: "NOT_FOUND" },
                { status: 404 }
            );
        }

        const category = await prisma.category.findUnique({
            where: { id },
            include: CATEGORY_INCLUDE,
        });

        if (!category) {
            return NextResponse.json(
                { error: "Category not found", code: "NOT_FOUND" },
                { status: 404 }
            );
        }

        if (category._count.posts > 0) {
            return NextResponse.json(
                {
                    error: "Cannot delete category with existing posts",
                    code: "CONFLICT",
                },
                { status: 409 }
            );
        }

        await prisma.category.delete({
            where: { id },
        });

        return NextResponse.json({ message: "Category deleted successfully" });
    } catch (error) {
        console.error("Error deleting category:", error);
        return NextResponse.json(
            { error: "Failed to delete category", code: "SERVER_ERROR" },
            { status: 500 }
        );
    }
}
