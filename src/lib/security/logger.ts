/**
 * Structured, redacting security logger.
 *
 * Every line is a single JSON object so it can be shipped to Loki/CloudWatch
 * without a parser. Sensitive keys (passwords, tokens, cookies, API keys) are
 * masked recursively before serialisation — a caller can pass a whole request
 * context and still never leak a credential.
 */

import { securityConfig } from "./config";

type Level = "debug" | "info" | "warn" | "error";

const LEVEL_WEIGHT: Record<Level, number> = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40,
};

const SENSITIVE_KEY =
    /pass(word)?|secret|token|authorization|cookie|api[-_]?key|otp|credential|session/i;

const REDACTED = "[redacted]";

function redactValue(value: unknown, depth = 0): unknown {
    if (depth > 6) return "[truncated]";
    if (value === null || value === undefined) return value;

    if (Array.isArray(value)) {
        return value.slice(0, 50).map((item) => redactValue(item, depth + 1));
    }

    if (typeof value === "object") {
        const source = value as Record<string, unknown>;
        const output: Record<string, unknown> = {};
        for (const [key, nested] of Object.entries(source)) {
            output[key] = SENSITIVE_KEY.test(key)
                ? REDACTED
                : redactValue(nested, depth + 1);
        }
        return output;
    }

    if (typeof value === "string") {
        // Cap free-form strings so a malicious payload cannot blow up logs.
        return value.length > 2_000 ? `${value.slice(0, 2_000)}…` : value;
    }

    return value;
}

export function newRequestId(): string {
    try {
        return crypto.randomUUID();
    } catch {
        return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }
}

const REQUEST_ID = /^[A-Za-z0-9._:-]{8,128}$/;

/** Accepts a correlation ID from a trusted proxy only when it is well-formed. */
export function readRequestId(headers: Headers): string | null {
    const raw = headers.get(securityConfig.requestIdHeader);
    if (!raw) return null;
    return REQUEST_ID.test(raw) ? raw : null;
}

function shouldLog(level: Level): boolean {
    return LEVEL_WEIGHT[level] >= LEVEL_WEIGHT[securityConfig.logLevel];
}

let alertWebhookWarned = false;

function emitAlert(event: string, fields: Record<string, unknown>) {
    const url = process.env.SECURITY_ALERT_WEBHOOK;
    if (!url) return;

    try {
        void fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                app: "blogino",
                event,
                timestamp: new Date().toISOString(),
                fields: redactValue(fields),
            }),
            signal: AbortSignal.timeout(3_000),
        }).catch((error) => {
            if (alertWebhookWarned) return;
            alertWebhookWarned = true;
            console.error("[security] alert webhook failed", error);
        });
    } catch (error) {
        if (alertWebhookWarned) return;
        alertWebhookWarned = true;
        console.error("[security] alert webhook failed", error);
    }
}

export interface SecurityLogFields {
    requestId?: string | null;
    ip?: string;
    userId?: string;
    method?: string;
    path?: string;
    status?: number;
    outcome?: "allowed" | "denied" | "error" | "rate_limited";
    [key: string]: unknown;
}

/**
 * Writes a structured security event. Never throws: logging failures must not
 * take down the request they are describing.
 */
export function logSecurity(
    level: Level,
    event: string,
    fields: SecurityLogFields = {},
): void {
    try {
        if (!shouldLog(level)) return;

        const payload = {
            timestamp: new Date().toISOString(),
            level,
            type: "security",
            event,
            ...(redactValue(fields) as Record<string, unknown>),
        };

        const line = JSON.stringify(payload);

        if (level === "error") console.error(line);
        else if (level === "warn") console.warn(line);
        else console.info(line);

        if (level === "error" || event.endsWith(".denied")) {
            emitAlert(event, fields);
        }
    } catch {
        // Swallow — a broken log line must never break a response.
    }
}

/** Convenience helpers used throughout the route handlers. */
export const securityLog = {
    /** An operation was rejected by an auth/authz/CSRF/rate-limit control. */
    denied(event: string, fields: SecurityLogFields = {}): void {
        logSecurity("warn", `${event}.denied`, {
            ...fields,
            outcome: fields.outcome ?? "denied",
        });
    },
    /** A control failed unexpectedly (Redis down, DB error, ...). */
    failure(event: string, fields: SecurityLogFields = {}): void {
        logSecurity("error", `${event}.failure`, {
            ...fields,
            outcome: "error",
        });
    },
    info(event: string, fields: SecurityLogFields = {}): void {
        logSecurity("info", event, fields);
    },
    debug(event: string, fields: SecurityLogFields = {}): void {
        logSecurity("debug", event, fields);
    },
};
