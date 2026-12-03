import { NextResponse } from "next/server";

import { isDatabaseUnavailableError } from "./db-errors";

/**
 * Shared helpers for route handlers: consistent error shapes, pagination and
 * boolean parsing. Every failure the client sees carries a machine-readable
 * `code` plus a safe human sentence — never a driver or framework message.
 */

export function apiError(
    message: string,
    status: number,
    code?: string,
): NextResponse {
    return NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status });
}

export function handleApiError(error: unknown, label: string): NextResponse {
    console.error(`[api:${label}] failed`, error);

    if (isDatabaseUnavailableError(error)) {
        return apiError(
            "The database is temporarily unavailable.",
            503,
            "SERVICE_UNAVAILABLE",
        );
    }

    return apiError("Something went wrong. Please try again.", 500, "SERVER_ERROR");
}

export interface Pagination {
    page: number;
    perPage: number;
    skip: number;
    take: number;
}

export function getPagination(
    searchParams: URLSearchParams,
    defaults: { perPage?: number; maxPerPage?: number } = {},
): Pagination {
    const perPage = Math.min(
        Math.max(Number(searchParams.get("perPage")) || defaults.perPage || 20, 1),
        defaults.maxPerPage ?? 100,
    );
    const page = Math.max(Number(searchParams.get("page")) || 1, 1);

    return {
        page,
        perPage,
        skip: (page - 1) * perPage,
        take: perPage,
    };
}

export function paginationMeta(total: number, { page, perPage }: Pagination) {
    return {
        total,
        page,
        perPage,
        totalPages: Math.max(Math.ceil(total / perPage), 1),
    };
}

export function readBool(
    value: unknown,
    fallback?: boolean,
): boolean | undefined {
    if (typeof value === "boolean") return value;
    if (value === "true") return true;
    if (value === "false") return false;
    return fallback;
}

/** Trims a value to a bounded string, or returns null when empty. */
export function optionalString(value: unknown, max = 500): string | null {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    return trimmed.slice(0, max);
}
