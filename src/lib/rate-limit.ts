/**
 * A tiny fixed-window rate limiter.
 *
 * It lives in module memory, so it protects a single server process rather
 * than a whole fleet — enough to blunt accidental double-submits and casual
 * scripted abuse without introducing a Redis dependency the project doesn't
 * have. Callers treat a `false` result as 429.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return true;
    }

    if (bucket.count >= limit) return false;

    bucket.count += 1;
    return true;
}

/** Test helper — clears state between cases. */
export function resetRateLimits() {
    buckets.clear();
}
