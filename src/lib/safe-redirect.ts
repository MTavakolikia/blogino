/**
 * Only ever redirect to a path on this site. Anything else (absolute URLs,
 * protocol-relative URLs, backslash tricks) falls back to the given default.
 */
export function safeInternalPath(value: unknown, fallback = "/dashboard"): string {
    if (typeof value !== "string" || !value) return fallback;

    // Must be a site-relative path, and must not escape to another origin.
    if (!value.startsWith("/")) return fallback;
    if (value.startsWith("//")) return fallback;
    if (value.includes("\\")) return fallback;
    if (/^\/\s*[a-z]+:/i.test(value)) return fallback;

    // Never bounce back into the auth pages themselves.
    if (/^\/(login|register|forget-password|reset-password)(\?|$)/.test(value)) {
        return fallback;
    }

    return value;
}
