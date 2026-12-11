import { describe, expect, it } from "vitest";

import {
    enforceRateLimit,
    markRedisUnavailableForTests,
    resetRateLimitState,
    type RateLimitStore,
} from "./rate-limit";

function fakeStore(kind: "redis" | "memory" = "redis"): RateLimitStore {
    const counts = new Map<string, number>();
    return {
        kind,
        async increment(key, windowMs) {
            const count = (counts.get(key) ?? 0) + 1;
            counts.set(key, count);
            return { count, ttlMs: windowMs };
        },
    };
}

function failingStore(): RateLimitStore {
    return {
        kind: "redis",
        async increment() {
            throw new Error("connection refused");
        },
    };
}

function requestFrom(ip = "203.0.113.9"): { headers: Headers } {
    const headers = new Headers();
    headers.set("x-forwarded-for", ip);
    return { headers };
}

describe("enforceRateLimit", () => {
    it("allows requests under the limit and blocks the next one", async () => {
        resetRateLimitState();
        const store = fakeStore();
        const identifiers = { userId: "user-1", ip: "203.0.113.9", store };

        const outcomes = [];
        for (let attempt = 0; attempt < 11; attempt += 1) {
            outcomes.push(
                await enforceRateLimit(requestFrom(), "comment", identifiers),
            );
        }

        expect(outcomes.slice(0, 10).every((item) => item.snapshot.allowed)).toBe(true);
        expect(outcomes[10]?.snapshot.allowed).toBe(false);
        expect(outcomes[10]?.snapshot.retryAfterSeconds).toBeGreaterThan(0);
        expect(outcomes[10]?.snapshot.policy).toBe("comment");
    });

    it("keeps independent buckets per user", async () => {
        resetRateLimitState();
        const store = fakeStore();

        for (let attempt = 0; attempt < 10; attempt += 1) {
            await enforceRateLimit(requestFrom(), "comment", {
                userId: "user-a",
                store,
            });
        }

        const otherUser = await enforceRateLimit(requestFrom(), "comment", {
            userId: "user-b",
            store,
        });

        expect(otherUser.snapshot.allowed).toBe(true);
    });

    it("keeps independent buckets per IP", async () => {
        resetRateLimitState();
        const store = fakeStore();

        for (let attempt = 0; attempt < 120; attempt += 1) {
            await enforceRateLimit(requestFrom("203.0.113.1"), "view", {
                ip: "203.0.113.1",
                store,
            });
        }

        const blocked = await enforceRateLimit(requestFrom("203.0.113.1"), "view", {
            ip: "203.0.113.1",
            store,
        });
        const otherIp = await enforceRateLimit(requestFrom("203.0.113.2"), "view", {
            ip: "203.0.113.2",
            store,
        });

        expect(blocked.snapshot.allowed).toBe(false);
        expect(otherIp.snapshot.allowed).toBe(true);
    });

    it("counts email buckets case-insensitively", async () => {
        resetRateLimitState();
        const store = fakeStore();

        const first = await enforceRateLimit(requestFrom(), "auth.forgot-password", {
            email: "Someone@Example.com",
            store,
        });
        const second = await enforceRateLimit(requestFrom(), "auth.forgot-password", {
            email: "someone@example.com",
            store,
        });

        expect(first.snapshot.allowed).toBe(true);
        // Second use of the same email still increments the same hashed key:
        // with a 3/hour limit it remains allowed, but the key must be shared.
        const third = await enforceRateLimit(requestFrom(), "auth.forgot-password", {
            email: "SOMEONE@example.com",
            store,
        });
        const fourth = await enforceRateLimit(requestFrom(), "auth.forgot-password", {
            email: "someone@example.com",
            store,
        });

        expect(second.snapshot.allowed).toBe(true);
        expect(third.snapshot.allowed).toBe(true);
        expect(fourth.snapshot.allowed).toBe(false);
    });

    it("propagates an injected store failure instead of hiding it", async () => {
        resetRateLimitState();

        // Injected stores are a test seam; the production Redis path catches
        // its own errors and falls back. A broken test store must fail loudly.
        await expect(
            enforceRateLimit(requestFrom(), "seo.optimize", {
                userId: "user-1",
                store: failingStore(),
            }),
        ).rejects.toThrow("connection refused");
    });

    it("marks the outcome as degraded when using the memory store", async () => {
        resetRateLimitState();
        const result = await enforceRateLimit(requestFrom(), "read.public", {
            ip: "203.0.113.9",
            store: fakeStore("memory"),
        });
        expect(result.snapshot.degraded).toBe(true);
        expect(result.snapshot.allowed).toBe(true);
    });

    it("enforces the strictest bucket when several apply", async () => {
        resetRateLimitState();
        const store = fakeStore();

        // auth.login: ip 10 / 15m and email 5 / 15m — the email bucket is
        // stricter, so the sixth attempt must be denied.
        let last = await enforceRateLimit(requestFrom(), "auth.login", {
            email: "target@example.com",
            store,
        });

        for (let attempt = 0; attempt < 5; attempt += 1) {
            last = await enforceRateLimit(requestFrom(), "auth.login", {
                email: "target@example.com",
                store,
            });
        }

        expect(last.snapshot.allowed).toBe(false);
        expect(last.snapshot.limit).toBe(5);
    });

    it("keeps Redis outage state deterministic for tests", async () => {
        resetRateLimitState();
        markRedisUnavailableForTests(1000);
        const result = await enforceRateLimit(requestFrom(), "read.public", {
            ip: "203.0.113.9",
            store: fakeStore(),
        });
        expect(result.snapshot.allowed).toBe(true);
    });
});
