/**
 * Distributed, policy-driven rate limiting.
 *
 * Production uses Redis (any Redis-compatible service) with an atomic
 * fixed-window counter. When Redis is not configured, or a command fails, the
 * limiter degrades according to `RATE_LIMIT_FAIL_MODE`:
 *
 * - `memory` (default): a conservative in-process counter with halved limits.
 *   It is not shared between instances, but it never fails open and keeps the
 *   app responsive during a Redis outage.
 * - `deny`: sensitive operations fail closed with a 503 until Redis recovers.
 *
 * Forwarded headers are only trusted when the deployment declares its proxy
 * chain (see `ip.ts`), so an attacker cannot rotate a spoofed IP to reset a
 * bucket.
 */

import { createHash } from "node:crypto";
import { Redis } from "ioredis";

import { securityConfig } from "./config";
import { getClientIp, ipNetwork } from "./ip";
import { securityLog } from "./logger";
import {
    getPolicy,
    type RateLimitBucket,
    type RateLimitDimension,
    type RateLimitPolicyName,
} from "./policies";

export interface RateLimitSnapshot {
    allowed: boolean;
    limit: number;
    remaining: number;
    resetAt: number;
    retryAfterSeconds: number;
    degraded: boolean;
    policy: string;
}

export interface RateLimitOutcome {
    snapshot: RateLimitSnapshot;
    /** True when Redis is required but unreachable and fail-mode is `deny`. */
    failClosed: boolean;
}

export interface RateLimitIdentifiers {
    userId?: string | null;
    email?: string | null;
    /** Server-derived IP override (tests / non-HTTP callers). */
    ip?: string | null;
    /** Injectable store for unit tests. */
    store?: RateLimitStore;
}

interface IncrementResult {
    count: number;
    ttlMs: number;
}

export interface RateLimitStore {
    readonly kind: "redis" | "memory";
    increment(key: string, windowMs: number): Promise<IncrementResult>;
}

const REDIS_HEALTH_COOLDOWN_MS = 30_000;

let redisClient: Redis | null = null;
let redisUnavailableUntil = 0;
let redisFailureLogged = false;

function hashIdentifier(value: string): string {
    return createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 24);
}

function redisUrl(): string | null {
    return securityConfig.rateLimit.redisUrl;
}

function getRedisClient(): Redis | null {
    const url = redisUrl();
    if (!url) return null;
    if (redisClient) return redisClient;

    try {
        redisClient = new Redis(url, {
            lazyConnect: true,
            enableOfflineQueue: false,
            maxRetriesPerRequest: 1,
            connectTimeout: securityConfig.rateLimit.connectTimeoutMs,
            commandTimeout: securityConfig.rateLimit.commandTimeoutMs,
            retryStrategy: (times) => Math.min(times * 250, 3_000),
            connectionName: "blogino-ratelimit",
        });

        redisClient.on("error", (error) => {
            if (redisFailureLogged) return;
            redisFailureLogged = true;
            securityLog.failure("rate_limit.redis", {
                message: error instanceof Error ? error.message : String(error),
            });
        });
    } catch (error) {
        securityLog.failure("rate_limit.redis_init", {
            message: error instanceof Error ? error.message : String(error),
        });
        return null;
    }

    return redisClient;
}

/**
 * Atomic fixed window: `INCR` and expiry set in one Lua script so two
 * instances cannot race between the increment and the TTL assignment.
 */
const FIXED_WINDOW_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

const redisStore: RateLimitStore = {
    kind: "redis",
    async increment(key, windowMs) {
        const client = getRedisClient();
        if (!client) throw new Error("Redis is not configured");

        const response = (await client.eval(
            FIXED_WINDOW_SCRIPT,
            1,
            key,
            String(windowMs),
        )) as unknown;

        if (!Array.isArray(response) || response.length < 2) {
            throw new Error("Unexpected Redis rate-limit response");
        }

        const count = Number(response[0]);
        const ttlMs = Number(response[1]);

        if (!Number.isFinite(count) || !Number.isFinite(ttlMs)) {
            throw new Error("Non-numeric Redis rate-limit response");
        }

        return { count, ttlMs: Math.max(ttlMs, 0) };
    },
};

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

function sweepMemoryBuckets(now: number) {
    if (memoryBuckets.size < 20_000) return;
    for (const [key, bucket] of memoryBuckets) {
        if (bucket.resetAt <= now) memoryBuckets.delete(key);
    }
}

const memoryStore: RateLimitStore = {
    kind: "memory",
    async increment(key, windowMs) {
        const now = Date.now();
        const existing = memoryBuckets.get(key);

        if (!existing || existing.resetAt <= now) {
            memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
            sweepMemoryBuckets(now);
            return { count: 1, ttlMs: windowMs };
        }

        existing.count += 1;
        return { count: existing.count, ttlMs: existing.resetAt - now };
    },
};

function keyFor(
    policy: string,
    dimension: RateLimitDimension,
    value: string,
): string {
    const safeValue = dimension === "email" ? hashIdentifier(value) : value;
    return `${securityConfig.rateLimit.prefix}:${policy}:${dimension}:${safeValue}`;
}

function bucketValue(
    bucket: RateLimitBucket,
    identifiers: { ip: string; network: string; userId?: string | null; email?: string | null },
): string | null {
    switch (bucket.dimension) {
        case "ip":
            return identifiers.ip;
        case "network":
            return identifiers.network;
        case "user":
            return identifiers.userId ?? null;
        case "email":
            return identifiers.email ? identifiers.email : null;
        default:
            return null;
    }
}

function effectiveLimit(bucket: RateLimitBucket, degraded: boolean): number {
    if (!degraded) return bucket.limit;
    return Math.max(1, Math.floor(bucket.limit * securityConfig.rateLimit.degradedFactor));
}

function emptySnapshot(policy: string): RateLimitSnapshot {
    return {
        allowed: true,
        limit: 0,
        remaining: 0,
        resetAt: Date.now(),
        retryAfterSeconds: 0,
        degraded: false,
        policy,
    };
}

/**
 * Evaluates every bucket in a policy and returns the strictest outcome.
 */
export async function enforceRateLimit(
    request: { headers: Headers },
    policyName: RateLimitPolicyName,
    identifiers: RateLimitIdentifiers = {},
): Promise<RateLimitOutcome> {
    const policy = getPolicy(policyName);

    if (!securityConfig.rateLimit.enabled) {
        const limit = Math.min(...policy.buckets.map((bucket) => bucket.limit));
        return {
            snapshot: { ...emptySnapshot(policy.name), limit, remaining: limit },
            failClosed: false,
        };
    }

    const ip = identifiers.ip ?? getClientIp(request.headers);
    const values = {
        ip,
        network: ipNetwork(ip),
        userId: identifiers.userId ?? null,
        email: identifiers.email ?? null,
    };

    const activeBuckets = policy.buckets
        .map((bucket) => ({ bucket, value: bucketValue(bucket, values) }))
        .filter((entry): entry is { bucket: RateLimitBucket; value: string } =>
            Boolean(entry.value),
        );

    if (activeBuckets.length === 0) {
        return { snapshot: emptySnapshot(policy.name), failClosed: false };
    }

    const suppliedStore = identifiers.store;
    const redisConfigured = Boolean(redisUrl()) && !suppliedStore;
    const redisHealthy = Date.now() >= redisUnavailableUntil;
    const now = Date.now();

    let results: IncrementResult[] = [];
    let degraded = !suppliedStore && (!redisConfigured || !redisHealthy);

    if (suppliedStore) {
        results = await Promise.all(
            activeBuckets.map(({ bucket, value }) =>
                suppliedStore.increment(keyFor(policy.name, bucket.dimension, value), bucket.windowMs),
            ),
        );
        degraded = suppliedStore.kind === "memory";
    } else if (redisConfigured && redisHealthy) {
        try {
            results = await Promise.all(
                activeBuckets.map(({ bucket, value }) =>
                    redisStore.increment(keyFor(policy.name, bucket.dimension, value), bucket.windowMs),
                ),
            );
            degraded = false;
            redisFailureLogged = false;
        } catch (error) {
            redisUnavailableUntil = Date.now() + REDIS_HEALTH_COOLDOWN_MS;
            securityLog.failure("rate_limit.redis_unavailable", {
                policy: policy.name,
                message: error instanceof Error ? error.message : String(error),
            });

            if (securityConfig.rateLimit.failMode === "deny") {
                const limit = Math.min(...activeBuckets.map(({ bucket }) => bucket.limit));
                return {
                    snapshot: {
                        allowed: false,
                        limit,
                        remaining: 0,
                        resetAt: Date.now() + REDIS_HEALTH_COOLDOWN_MS,
                        retryAfterSeconds: Math.ceil(REDIS_HEALTH_COOLDOWN_MS / 1000),
                        degraded: true,
                        policy: policy.name,
                    },
                    failClosed: true,
                };
            }

            degraded = true;
            results = await Promise.all(
                activeBuckets.map(({ bucket, value }) =>
                    memoryStore.increment(keyFor(policy.name, bucket.dimension, value), bucket.windowMs),
                ),
            );
        }
    } else {
        // No Redis configured (or inside the outage cooldown): conservative
        // in-process fallback with halved limits.
        degraded = true;
        results = await Promise.all(
            activeBuckets.map(({ bucket, value }) =>
                memoryStore.increment(keyFor(policy.name, bucket.dimension, value), bucket.windowMs),
            ),
        );
    }

    let allowed = true;
    let remaining = Number.POSITIVE_INFINITY;
    let limit = Number.POSITIVE_INFINITY;
    let resetAt = now;
    let retryAfterSeconds = 0;

    activeBuckets.forEach(({ bucket }, index) => {
        const result = results[index];
        const bucketLimit = effectiveLimit(bucket, degraded);
        const bucketRemaining = Math.max(0, bucketLimit - result.count);
        const bucketResetAt = now + result.ttlMs;
        const bucketAllowed = result.count <= bucketLimit;

        if (!bucketAllowed) {
            allowed = false;
            retryAfterSeconds = Math.max(
                retryAfterSeconds,
                Math.max(1, Math.ceil(result.ttlMs / 1000)),
            );
            resetAt = Math.max(resetAt, bucketResetAt);
        }

        remaining = Math.min(remaining, bucketRemaining);
        limit = Math.min(limit, bucketLimit);
        resetAt = Math.max(resetAt, bucketResetAt);
    });

    if (!allowed && retryAfterSeconds === 0) retryAfterSeconds = 1;

    return {
        snapshot: {
            allowed,
            limit: Number.isFinite(limit) ? limit : 0,
            remaining: Number.isFinite(remaining) ? remaining : 0,
            resetAt,
            retryAfterSeconds,
            degraded,
            policy: policy.name,
        },
        failClosed: false,
    };
}

/** Test helper: clears the in-process fallback between cases. */
export function resetRateLimitState(): void {
    memoryBuckets.clear();
    redisUnavailableUntil = 0;
    redisFailureLogged = false;
}

/** Test helper: keeps the Redis health cooldown deterministic. */
export function markRedisUnavailableForTests(ms: number): void {
    redisUnavailableUntil = Date.now() + ms;
}
