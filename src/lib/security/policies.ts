/**
 * Rate-limit policies.
 *
 * Limits are intentionally explicit per endpoint category rather than one
 * global number: authentication is tight, reads are generous, and expensive
 * operations (SEO/AI scans, uploads) are rare. Each bucket is evaluated
 * independently and the strictest result wins.
 *
 * Tune these values for real traffic — they are safe defaults, not laws.
 */

export type RateLimitDimension = "ip" | "network" | "user" | "email";

export interface RateLimitBucket {
    dimension: RateLimitDimension;
    limit: number;
    windowMs: number;
}

export interface RateLimitPolicy {
    /** Short identifier surfaced in `X-RateLimit-Policy`. */
    name: string;
    buckets: readonly RateLimitBucket[];
}

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

export const rateLimitPolicies = {
    /** Sign-in: IP protects spraying, email protects one targeted account. */
    "auth.login": {
        name: "auth.login",
        buckets: [
            { dimension: "ip", limit: 10, windowMs: 15 * MINUTE },
            { dimension: "email", limit: 5, windowMs: 15 * MINUTE },
        ],
    },

    "auth.register": {
        name: "auth.register",
        buckets: [
            { dimension: "ip", limit: 5, windowMs: HOUR },
            { dimension: "network", limit: 20, windowMs: HOUR },
        ],
    },

    "auth.forgot-password": {
        name: "auth.forgot-password",
        buckets: [
            { dimension: "ip", limit: 5, windowMs: 15 * MINUTE },
            { dimension: "email", limit: 3, windowMs: HOUR },
        ],
    },

    "auth.reset-password": {
        name: "auth.reset-password",
        buckets: [
            { dimension: "ip", limit: 10, windowMs: HOUR },
            { dimension: "network", limit: 30, windowMs: HOUR },
        ],
    },

    "auth.change-password": {
        name: "auth.change-password",
        buckets: [
            { dimension: "user", limit: 5, windowMs: 15 * MINUTE },
            { dimension: "ip", limit: 20, windowMs: 15 * MINUTE },
        ],
    },

    "auth.logout": {
        name: "auth.logout",
        buckets: [{ dimension: "ip", limit: 60, windowMs: MINUTE }],
    },

    /** Image uploads are storage + CPU expensive. */
    upload: {
        name: "upload",
        buckets: [
            { dimension: "user", limit: 10, windowMs: HOUR },
            { dimension: "ip", limit: 20, windowMs: HOUR },
        ],
    },

    /** Any state-changing write to articles/categories/settings/users. */
    write: {
        name: "write",
        buckets: [
            { dimension: "user", limit: 60, windowMs: MINUTE },
            { dimension: "ip", limit: 120, windowMs: MINUTE },
        ],
    },

    comment: {
        name: "comment",
        buckets: [
            { dimension: "user", limit: 10, windowMs: MINUTE },
            { dimension: "ip", limit: 20, windowMs: MINUTE },
        ],
    },

    reaction: {
        name: "reaction",
        buckets: [
            { dimension: "user", limit: 120, windowMs: MINUTE },
            { dimension: "ip", limit: 200, windowMs: MINUTE },
        ],
    },

    view: {
        name: "view",
        buckets: [{ dimension: "ip", limit: 120, windowMs: MINUTE }],
    },

    newsletter: {
        name: "newsletter",
        buckets: [
            { dimension: "ip", limit: 5, windowMs: HOUR },
            { dimension: "network", limit: 20, windowMs: HOUR },
        ],
    },

    /** External API / CPU heavy. */
    "seo.optimize": {
        name: "seo.optimize",
        buckets: [
            { dimension: "user", limit: 5, windowMs: MINUTE },
            { dimension: "ip", limit: 10, windowMs: MINUTE },
        ],
    },

    "seo.preview": {
        name: "seo.preview",
        buckets: [{ dimension: "user", limit: 30, windowMs: MINUTE }],
    },

    /** Destructive admin operations (role changes, deletions). */
    sensitive: {
        name: "sensitive",
        buckets: [{ dimension: "user", limit: 10, windowMs: MINUTE }],
    },

    /** Anonymous reads. Generous but still bounded. */
    "read.public": {
        name: "read.public",
        buckets: [
            { dimension: "ip", limit: 120, windowMs: MINUTE },
            { dimension: "network", limit: 600, windowMs: MINUTE },
        ],
    },

    /** Authenticated reads. */
    "read.auth": {
        name: "read.auth",
        buckets: [{ dimension: "user", limit: 300, windowMs: MINUTE }],
    },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitPolicyName = keyof typeof rateLimitPolicies;

export function getPolicy(name: RateLimitPolicyName): RateLimitPolicy {
    return rateLimitPolicies[name];
}
