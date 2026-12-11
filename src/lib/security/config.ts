/**
 * Central, read-only security configuration.
 *
 * Every security decision in the app reads from this module instead of
 * scattering `process.env` lookups across route handlers. Values are parsed
 * once at module load; invalid numbers fall back to the safe default rather
 * than crashing a request.
 *
 * This module is server-only by convention (it is never imported by a Client
 * Component).
 */

const env = process.env;

function readInt(name: string, fallback: number): number {
    const raw = env[name];
    if (raw === undefined || raw === "") return fallback;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

function readBool(name: string, fallback: boolean): boolean {
    const raw = env[name];
    if (raw === undefined || raw === "") return fallback;
    return raw === "1" || raw.toLowerCase() === "true";
}

function readList(name: string): string[] {
    return (env[name] ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

const isProduction = env.NODE_ENV === "production";

/**
 * How many reverse proxies append to `X-Forwarded-For` in front of the app.
 *
 * - `1` (default in production/Vercel): Nginx/Vercel appends the real client
 *   address as the right-most entry.
 * - `0`: no proxy; forwarded headers are ignored and treated as untrusted.
 *
 * Override with `TRUST_PROXY_HOPS` when the chain length differs.
 */
const trustProxyHops = readInt(
    "TRUST_PROXY_HOPS",
    env.VERCEL ? 1 : isProduction ? 1 : 0,
);

const failMode = env.RATE_LIMIT_FAIL_MODE === "deny" ? "deny" : "memory";

export const securityConfig = Object.freeze({
    isProduction,
    /** Public origin of the site, used for canonical URLs and origin checks. */
    appOrigin: env.NEXT_PUBLIC_SITE_URL ?? env.APP_ORIGIN ?? null,
    allowedOrigins: readList("ALLOWED_ORIGINS"),
    trustProxyHops,
    logLevel: (env.SECURITY_LOG_LEVEL ?? (isProduction ? "info" : "debug")) as
        | "debug"
        | "info"
        | "warn"
        | "error",
    requestIdHeader: "x-request-id",
    csrf: Object.freeze({
        /** Set `CSRF_PROTECTION=off` only for non-browser API consumers. */
        enabled: env.CSRF_PROTECTION !== "off",
        /**
         * Browsers always attach `Origin` to `fetch`/form POSTs. Rejecting
         * origin-less mutations in production closes the classic CSRF gap.
         */
        requireOrigin: readBool("CSRF_REQUIRE_ORIGIN", isProduction),
    }),
    session: Object.freeze({
        cookieName: env.SESSION_COOKIE_NAME ?? "auth_token",
        issuer: "blogino",
        audience: "blogino-web",
        algorithm: "HS256" as const,
        sessionDays: readInt("SESSION_DAYS", 1),
        rememberDays: readInt("SESSION_REMEMBER_DAYS", 30),
        clockToleranceSeconds: 30,
    }),
    rateLimit: Object.freeze({
        enabled: env.RATE_LIMIT_DISABLED !== "true",
        redisUrl: env.REDIS_URL ?? env.UPSTASH_REDIS_URL ?? null,
        prefix: env.RATE_LIMIT_PREFIX ?? "blogino:rl",
        /** `memory` = conservative in-process fallback; `deny` = fail closed. */
        failMode: failMode as "memory" | "deny",
        /** Multiplier applied to limits when Redis is unavailable. */
        degradedFactor: clamp(Number(env.RATE_LIMIT_DEGRADED_FACTOR ?? "0.5") || 0.5, 0.1, 1),
        connectTimeoutMs: readInt("REDIS_CONNECT_TIMEOUT_MS", 2000),
        commandTimeoutMs: readInt("REDIS_COMMAND_TIMEOUT_MS", 1500),
    }),
    bodyLimits: Object.freeze({
        json: readInt("MAX_JSON_BODY_BYTES", 1 * 1024 * 1024),
        upload: readInt("MAX_UPLOAD_BODY_BYTES", 8 * 1024 * 1024),
        comment: readInt("MAX_COMMENT_BODY_BYTES", 16 * 1024),
    }),
    hsts: Object.freeze({
        maxAge: readInt("HSTS_MAX_AGE", 63_072_000),
        includeSubDomains: readBool("HSTS_INCLUDE_SUBDOMAINS", true),
        preload: readBool("HSTS_PRELOAD", true),
    }),
    csp: Object.freeze({
        reportUri: env.CSP_REPORT_URI ?? null,
        reportOnly: env.CSP_REPORT_ONLY === "true",
    }),
    uploads: Object.freeze({
        maxBytes: readInt("MAX_IMAGE_BYTES", 4 * 1024 * 1024),
    }),
});

export type SecurityConfig = typeof securityConfig;
