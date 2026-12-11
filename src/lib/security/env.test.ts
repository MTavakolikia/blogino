import { describe, expect, it } from "vitest";

import { validateEnvironment } from "./env";

const BASE_ENV = {
    NODE_ENV: "production",
    JWT_SECRET: "a-very-long-and-random-production-secret-value",
    DATABASE_URL: "postgresql://user:pass@localhost:5432/blogino",
    NEXT_PUBLIC_SITE_URL: "https://blogino.example.com",
    REDIS_URL: "rediss://default:pass@redis.example.com:6379",
} as NodeJS.ProcessEnv;

function issuesFor(overrides: Partial<NodeJS.ProcessEnv>): string[] {
    return validateEnvironment({ ...BASE_ENV, ...overrides }).map(
        (issue) => issue.variable,
    );
}

describe("validateEnvironment", () => {
    it("accepts a complete production configuration", () => {
        expect(validateEnvironment(BASE_ENV)).toEqual([]);
    });

    it("requires JWT_SECRET", () => {
        expect(issuesFor({ JWT_SECRET: "" })).toContain("JWT_SECRET");
    });

    it("rejects a placeholder secret", () => {
        expect(issuesFor({ JWT_SECRET: "changeme" })).toContain("JWT_SECRET");
    });

    it("rejects a short production secret", () => {
        expect(issuesFor({ JWT_SECRET: "short-secret" })).toContain("JWT_SECRET");
    });

    it("requires a database URL", () => {
        expect(
            issuesFor({
                DATABASE_URL: undefined,
                DATABASE_URL_POOLED: undefined,
                POSTGRES_URL: undefined,
                PRISMA_DATABASE_URL: undefined,
            }),
        ).toContain("DATABASE_URL");
    });

    it("rejects a malformed Redis URL", () => {
        expect(issuesFor({ REDIS_URL: "http://redis.example.com" })).toContain("REDIS_URL");
    });

    it("warns but does not fail when Redis is absent", () => {
        const issues = validateEnvironment({ ...BASE_ENV, REDIS_URL: undefined });
        const redis = issues.find((issue) => issue.variable === "REDIS_URL");
        expect(redis?.severity).toBe("warning");
    });

    it("flags private-looking values in NEXT_PUBLIC_*", () => {
        expect(
            issuesFor({ NEXT_PUBLIC_DATABASE_PASSWORD: "leaked" }),
        ).toContain("NEXT_PUBLIC_DATABASE_PASSWORD");
    });

    it("flags an unknown fail mode", () => {
        expect(issuesFor({ RATE_LIMIT_FAIL_MODE: "open" })).toContain(
            "RATE_LIMIT_FAIL_MODE",
        );
    });

    it("warns when a production deployment ignores forwarded headers", () => {
        expect(issuesFor({ TRUST_PROXY_HOPS: "0" })).toContain("TRUST_PROXY_HOPS");
    });

    it("does not require a site URL outside production", () => {
        const issues = validateEnvironment({
            ...BASE_ENV,
            NODE_ENV: "development",
            NEXT_PUBLIC_SITE_URL: undefined,
        });
        expect(issues.map((issue) => issue.variable)).not.toContain(
            "NEXT_PUBLIC_SITE_URL",
        );
    });
});
