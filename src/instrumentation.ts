/**
 * Next.js instrumentation hook.
 *
 * `register()` runs once per server process before the first request. We use
 * it to fail fast on an invalid security configuration (missing/weak
 * `JWT_SECRET`, no database URL, secrets accidentally exported to the client)
 * instead of discovering the problem on the first login.
 */
export async function register(): Promise<void> {
    if (process.env.NEXT_RUNTIME !== "nodejs") return;

    const { assertEnvironment } = await import("./lib/security/env");
    assertEnvironment();
}
