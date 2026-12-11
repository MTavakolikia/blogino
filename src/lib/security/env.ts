/**
 * Startup environment validation.
 *
 * Runs once from `instrumentation.ts` on the Node.js runtime. In production a
 * missing/weak `JWT_SECRET` or database URL aborts startup rather than letting
 * the app serve traffic with a forgeable session; softer issues are logged as
 * structured warnings so operators see them immediately.
 */

import { securityLog } from "./logger";

export type EnvSeverity = "error" | "warning";

export interface EnvIssue {
    severity: EnvSeverity;
    variable: string;
    message: string;
}

const PLACEHOLDER_SECRETS = new Set([
    "replace-with-a-long-random-secret",
    "changeme",
    "change-me",
    "secret",
    "your-secret-key",
    "test",
]);

const PUBLIC_SENSITIVE_NAME =
    /NEXT_PUBLIC_.*(SECRET|PASSWORD|TOKEN|API_KEY|PRIVATE|DATABASE)/i;

export function validateEnvironment(
    env: NodeJS.ProcessEnv = process.env,
): EnvIssue[] {
    const issues: EnvIssue[] = [];
    const isProduction = env.NODE_ENV === "production";

    const jwtSecret = env.JWT_SECRET ?? "";
    if (!jwtSecret) {
        issues.push({
            severity: "error",
            variable: "JWT_SECRET",
            message: "JWT_SECRET is required; session tokens cannot be signed.",
        });
    } else if (PLACEHOLDER_SECRETS.has(jwtSecret.toLowerCase())) {
        issues.push({
            severity: "error",
            variable: "JWT_SECRET",
            message: "JWT_SECRET still contains the example placeholder.",
        });
    } else if (isProduction && jwtSecret.length < 32) {
        issues.push({
            severity: "error",
            variable: "JWT_SECRET",
            message: "JWT_SECRET must be at least 32 characters in production.",
        });
    } else if (jwtSecret.length < 16) {
        issues.push({
            severity: "warning",
            variable: "JWT_SECRET",
            message: "JWT_SECRET is shorter than 16 characters.",
        });
    }

    const hasDatabase = Boolean(
        env.DATABASE_URL ??
            env.DATABASE_URL_POOLED ??
            env.POSTGRES_URL ??
            env.PRISMA_DATABASE_URL,
    );
    if (!hasDatabase) {
        issues.push({
            severity: "error",
            variable: "DATABASE_URL",
            message: "No PostgreSQL connection string is configured.",
        });
    }

    const siteUrl = env.NEXT_PUBLIC_SITE_URL;
    if (isProduction) {
        if (!siteUrl) {
            issues.push({
                severity: "warning",
                variable: "NEXT_PUBLIC_SITE_URL",
                message: "Set the public HTTPS origin used for canonical URLs and origin checks.",
            });
        } else if (!siteUrl.startsWith("https://")) {
            issues.push({
                severity: "warning",
                variable: "NEXT_PUBLIC_SITE_URL",
                message: "Public site URL is not HTTPS.",
            });
        }
    }

    const redisUrl = env.REDIS_URL ?? env.UPSTASH_REDIS_URL;
    if (!redisUrl) {
        issues.push({
            severity: isProduction ? "warning" : "warning",
            variable: "REDIS_URL",
            message:
                "Redis is not configured; rate limiting falls back to a conservative per-instance counter.",
        });
    } else if (!/^rediss?:\/\//i.test(redisUrl)) {
        issues.push({
            severity: "error",
            variable: "REDIS_URL",
            message: "REDIS_URL must start with redis:// or rediss://.",
        });
    }

    if (isProduction && (env.TRUST_PROXY_HOPS ?? "") === "0") {
        issues.push({
            severity: "warning",
            variable: "TRUST_PROXY_HOPS",
            message:
                "Forwarded headers are ignored; every anonymous client shares one rate-limit bucket.",
        });
    }

    if (isProduction && env.CSRF_REQUIRE_ORIGIN === "false") {
        issues.push({
            severity: "warning",
            variable: "CSRF_REQUIRE_ORIGIN",
            message: "Origin-less state-changing requests are accepted in production.",
        });
    }

    if (env.RATE_LIMIT_FAIL_MODE && !["memory", "deny"].includes(env.RATE_LIMIT_FAIL_MODE)) {
        issues.push({
            severity: "warning",
            variable: "RATE_LIMIT_FAIL_MODE",
            message: "Unknown value; defaulting to `memory`.",
        });
    }

    for (const key of Object.keys(env)) {
        if (PUBLIC_SENSITIVE_NAME.test(key)) {
            issues.push({
                severity: "error",
                variable: key,
                message:
                    "Private-looking values must not be exposed through NEXT_PUBLIC_* (they are bundled into the browser).",
            });
        }
    }

    return issues;
}

/**
 * Logs warnings and throws on errors. Skipped during `next build`, where the
 * production environment is not necessarily available yet.
 */
export function assertEnvironment(env: NodeJS.ProcessEnv = process.env): void {
    if (env.NEXT_PHASE === "phase-production-build") return;

    const issues = validateEnvironment(env);
    const errors = issues.filter((issue) => issue.severity === "error");

    for (const issue of issues) {
        securityLog[issue.severity === "error" ? "failure" : "denied"](
            "environment.invalid",
            { variable: issue.variable, message: issue.message },
        );
    }

    if (errors.length > 0) {
        const summary = errors.map((issue) => issue.variable).join(", ");
        throw new Error(`Invalid security environment: ${summary}`);
    }
}
