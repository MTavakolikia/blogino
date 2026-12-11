# Rate limiting

Blogino uses a distributed, policy-driven limiter backed by Redis. The
implementation lives in `src/lib/security/rate-limit.ts`; policies are in
`src/lib/security/policies.ts`; routes call `rateLimitGuard` from
`src/lib/security/guard.ts`.

## How it works

1. A route handler calls `rateLimitGuard(request, "policy-name", identifiers)`.
2. The policy lists one or more **buckets**, each with a dimension, limit and
   window. Every active bucket is incremented; the strictest result wins.
3. Redis runs an atomic Lua script (`INCR` + `PEXPIRE` + `PTTL`) so multiple
   app instances cannot race the counter and its TTL.
4. A rejected request receives `429` (or `503` in fail-closed mode) with:

   | Header | Meaning |
   |--------|---------|
   | `Retry-After` | Seconds until the window resets |
   | `X-RateLimit-Limit` | Effective limit for the strictest bucket |
   | `X-RateLimit-Remaining` | Remaining requests (`0` when blocked) |
   | `X-RateLimit-Reset` | Unix timestamp (seconds) when the window resets |
   | `X-RateLimit-Policy` | Policy name |
   | `X-RateLimit-Degraded` | `1` when Redis is unavailable and limits are reduced |

   Successful responses also carry the informational `X-RateLimit-*` headers
   when the handler calls `withRateLimitHeaders`.

## Identifiers

| Dimension | Value | Notes |
|-----------|-------|-------|
| `ip` | Client IP | Extracted from the **right-most trusted** `X-Forwarded-For` entry, or `X-Real-IP`, according to `TRUST_PROXY_HOPS`. Never the left-most value. |
| `network` | `/24` (IPv4) or `/64` (IPv6) | Stops rotating one address inside a subnet from resetting a bucket. |
| `user` | Authenticated user id | Set by the route after authentication. |
| `email` | Normalised email | Hashed (SHA-256, truncated) before it becomes a Redis key, so addresses are not stored in plaintext. |

In development (`TRUST_PROXY_HOPS=0`) forwarded headers are ignored and the
bucket is `unknown`; this is deliberate: a local client must not be able to
choose its own key.

## Policies

| Policy | Buckets | Used by |
|--------|---------|---------|
| `auth.login` | IP 10/15m, email 5/15m | `POST /api/auth/login` |
| `auth.register` | IP 5/h, network 20/h | `POST /api/auth/register` |
| `auth.forgot-password` | IP 5/15m, email 3/h | `POST /api/auth/forgot-password` |
| `auth.reset-password` | IP 10/h, network 30/h | `POST /api/auth/reset-password` |
| `auth.change-password` | user 5/15m, IP 20/15m | `POST /api/auth/change-password` |
| `auth.logout` | IP 60/m | `POST /api/auth/logout` |
| `upload` | user 10/h, IP 20/h | `POST /api/upload` |
| `write` | user 60/m, IP 120/m | post/category/user/settings mutations, notifications |
| `comment` | user 10/m, IP 20/m | comment create/edit/delete |
| `reaction` | user 120/m, IP 200/m | likes, saved posts |
| `view` | IP 120/m | post view counter |
| `newsletter` | IP 5/h, network 20/h | newsletter subscribe |
| `seo.optimize` | user 5/m, IP 10/m | SEO optimisation |
| `seo.preview` | user 30/m | SEO preview |
| `sensitive` | user 10/m | role changes, deletions, settings, reading-history clear |
| `read.public` | IP 120/m, network 600/m | public listings |
| `read.auth` | user 300/m | authenticated listings (media, history) |

Tune these in `policies.ts` for your traffic. They are safe defaults, not laws.

## Failure modes

Set `RATE_LIMIT_FAIL_MODE`:

- **`memory` (default)** — if Redis is not configured or a command fails,
  requests are counted in a per-process map with limits multiplied by
  `RATE_LIMIT_DEGRADED_FACTOR` (default `0.5`, minimum 1). The app stays
  available; limits are weaker across instances. After a failure, Redis is not
  retried for 30 seconds to avoid adding latency to every request.
- **`deny`** — a Redis failure returns `503` with `Retry-After` and
  `X-RateLimit-Degraded: 1` for rate-limited operations. Choose this when you
  would rather reject than serve with weaker abuse protection.

The limiter never logs Redis hostnames or full keys.

## Redis setup

```
REDIS_URL="rediss://default:PASSWORD@redis.internal:6379"
RATE_LIMIT_PREFIX="blogino:rl"
REDIS_CONNECT_TIMEOUT_MS="2000"
REDIS_COMMAND_TIMEOUT_MS="1500"
```

- Use TLS (`rediss://`) and a private network.
- Any Redis-compatible service works (self-hosted, ElastiCache, Upstash,
  Memorystore, …). No vendor SDK is required.
- Keys are `blogino:rl:<policy>:<dimension>:<value>` and expire with their
  window, so memory use is bounded by traffic, not by history.

## Multi-instance consistency

All instances share the same Redis keys, so a user blocked on instance A is
blocked on instance B within the same window. The Lua script is atomic, so two
instances incrementing simultaneously cannot produce a lost update or a key
without a TTL.

## Testing

```bash
npm run test:unit -- src/lib/security/rate-limit.test.ts
```

The tests cover per-user/per-IP independence, email normalisation, strictest
bucket selection, memory degradation, and the injected-store test seam. For a
production-like test, stop Redis and confirm the app returns 429/503 rather
than a 500.

## Adding a route

```ts
import { rateLimitGuard } from "@/lib/security/guard";

export async function POST(request: AuthenticatedRequest) {
    const authError = await authenticateAPI(request);
    if (authError) return authError;

    const limit = await rateLimitGuard(request, "write", {
        userId: request.user!.id,
    });
    if (limit.response) return limit.response;

    // ... validate body, check ownership, write
}
```

Order matters: rate limit **before** touching the database, and authenticate
first when the policy uses the `user` dimension.
