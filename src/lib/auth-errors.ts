/**
 * Turns any authentication failure into one friendly, non-technical sentence.
 *
 * Rules: never surface a raw server message, never reveal whether an email is
 * registered, and always tell the person what to do next.
 */
export type AuthErrorKind =
    | "credentials"
    | "inactive"
    | "exists"
    | "validation"
    | "rate-limited"
    | "network"
    | "expired-token"
    | "server";

const MESSAGES: Record<AuthErrorKind, string> = {
    credentials: "That email and password don’t match. Please try again.",
    inactive:
        "This account has been deactivated. Please contact an administrator.",
    exists:
        "An account with this email already exists. Try logging in instead.",
    validation: "Please check the highlighted fields and try again.",
    "rate-limited":
        "Too many attempts. Please wait a moment before trying again.",
    network:
        "We couldn’t reach Blogino. Check your connection and try again.",
    "expired-token":
        "This reset link is no longer valid. Request a new one to continue.",
    server: "Something went wrong on our side. Please try again in a moment.",
};

export function authErrorMessage(kind: AuthErrorKind): string {
    return MESSAGES[kind];
}

/**
 * Maps a `fetch`/axios failure (or an explicit status code) to an AuthErrorKind.
 * `code` is an optional machine-readable value from our own API — never a
 * driver or framework error string.
 */
export function classifyAuthError(
    input: { status?: number; code?: string } | unknown,
): AuthErrorKind {
    if (typeof input === "object" && input !== null) {
        const { status, code } = input as { status?: number; code?: string };

        if (code === "INACTIVE") return "inactive";
        if (code === "USER_EXISTS") return "exists";
        if (code === "INVALID_TOKEN" || code === "EXPIRED_TOKEN") return "expired-token";
        if (code === "VALIDATION") return "validation";
        if (code === "RATE_LIMITED") return "rate-limited";

        if (status === 409) return "exists";
        if (status === 429) return "rate-limited";
        if (status === 400 || status === 422) return "validation";
        if (status === 401 || status === 403 || status === 404) return "credentials";
        if (typeof status === "number" && status >= 500) return "server";
    }

    return "network";
}

/** Convenience: read a friendly message straight from an API response body. */
export function messageFromResponse(
    status: number,
    body: unknown,
): string {
    const code =
        typeof body === "object" && body !== null && "code" in body
            ? String((body as { code?: unknown }).code ?? "")
            : undefined;

    return authErrorMessage(classifyAuthError({ status, code }));
}
