# Security

Blogino's security controls are implemented in code, not only in documentation.
This page is the entry point:

- [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) — what was found, fixed, and what
  remains.
- [SECURITY_DEPLOYMENT.md](./SECURITY_DEPLOYMENT.md) — production hardening for
  Linux, Nginx, Redis, CDN/WAF, monitoring and incident response.
- [docs/RATE_LIMITING.md](./docs/RATE_LIMITING.md) — policies, identifiers,
  Redis configuration and failure behaviour.

## Threat model

The application is a public blog with an authenticated dashboard. The primary
assets are user accounts, the administrator role, article/comment integrity,
uploaded files, and the database. The controls below assume:

- the network edge may be attacked (credential stuffing, scraping, floods);
- the browser is hostile (XSS, CSRF, clickjacking, open redirects);
- request data is hostile (validation, mass assignment, IDOR, SSRF);
- dependencies and configuration can regress.

## Controls

### Authentication & sessions

- **Password hashing**: Argon2id (`m=19456`, `t=2`, `p=1`, OWASP baseline) for
  all new/updated passwords. Legacy bcrypt hashes still verify and are upgraded
  transparently on the next successful login (`src/utils/auth.ts`).
- **Password policy**: at least 8 characters with a letter and a number
  (`src/lib/validators/auth.ts`), shared by registration, reset and change.
- **Enumeration resistance**: login returns the same error and performs a real
  Argon2 verification against a dummy hash for unknown emails, so timing and
  wording do not reveal whether an account exists. Forgot-password always
  returns the same response.
- **Sessions**: HS256 JWT in the `auth_token` cookie (`HttpOnly`, `Secure` in
  production, `SameSite=Lax`, `Path=/`, explicit expiry). Every login mints a
  new token (`jti`) — session rotation. Tokens carry a fingerprint of the
  password hash, so changing/resetting a password revokes every older session
  without a schema change (`src/lib/security/session.ts`).
- **Server-side authority**: the proxy only gates dashboard pages. Every Route
  Handler independently calls `authenticateAPI()`, which re-reads the user from
  the database on each request (role, active flag, password fingerprint).
- **Role checks**: `ADMIN`, `AUTHOR`, `USER`. Role changes are admin-only and
  an admin can never change their own role; the last active admin cannot be
  demoted or deleted.

### Authorization & input handling

- All mutations validate bodies with Zod after a **size-limited streamed read**
  (`src/lib/security/validation.ts`). `request.json()` is not used in hardened
  routes. Unknown fields are stripped, so mass assignment is not possible.
- Route parameters are validated as opaque identifiers (`parseRouteId`), which
  rejects traversal and query smuggling.
- Ownership is checked from the database on every write (posts, comments,
  media, profiles). The acting user is always the session user, never a
  client-supplied id.
- Error responses use a stable `{ error, code, requestId }` envelope; driver
  and stack messages are never returned.
- Uploads are validated by **magic bytes**, not the declared MIME type. The
  extension is chosen server-side; SVG and unknown formats are rejected.
  Stored paths are generated and asserted to remain under `public/uploads`.

### HTTP & browser security

- **Security headers** (proxy + `next.config.ts` fallback):
  `Content-Security-Policy` with a per-request nonce and `strict-dynamic`,
  `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`,
  `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`,
  `Cross-Origin-Resource-Policy: same-origin`.
- **CSRF**: `Origin`/`Referer` and `Sec-Fetch-Site` are validated for every
  state-changing request in the proxy (`src/lib/security/origin.ts`), in
  addition to `SameSite=Lax` cookies. Origin-less authenticated mutations are
  rejected in production.
- **Open redirects**: only same-origin, path-relative redirects are produced;
  the login `next` parameter is used as a path, not an absolute URL.
- **XSS**: article HTML is sanitised before rendering; the CSP blocks injected
  scripts. Remote images are limited to the hosts in `next.config.ts`.
- **Caching**: authenticated API and dashboard responses are `no-store`; no
  user-specific data is cached in a shared cache.

### Abuse prevention

- **Distributed rate limiting** via Redis and an atomic Lua fixed-window
  counter. Policies are per endpoint category with multiple dimensions
  (IP, /24 or /64 network, user, email). 429 responses include `Retry-After`
  and `X-RateLimit-*` headers.
- **Client IP extraction never trusts the left-most `X-Forwarded-For` value.**
  It reads the address appended by the closest trusted proxy according to
  `TRUST_PROXY_HOPS`. In development forwarded headers are ignored.
- **Failure mode**: `memory` (default) halves limits and keeps serving during a
  Redis outage; `deny` fails closed with 503 for sensitive operations.
- **Resource limits**: body caps for JSON, comments and multipart uploads;
  bounded pagination and listing `take` values.

### SSRF, injection, logging

- `src/lib/security/ssrf.ts` provides an allow-listable, private-range-blocking,
  DNS-revalidating `safeFetch` for any future user-supplied URL feature.
- All database access goes through Prisma's parameterised queries. No shell
  execution is used anywhere in the application.
- Security events are structured JSON with a request correlation id
  (`x-request-id`). Passwords, tokens, cookies, secrets and API keys are
  redacted recursively. An optional webhook (`SECURITY_ALERT_WEBHOOK`) receives
  denied/error events for alerting.
- Startup validation (`src/instrumentation.ts` → `src/lib/security/env.ts`)
  aborts production startup on a missing/weak `JWT_SECRET`, missing database
  URL, malformed Redis URL, or secrets exposed through `NEXT_PUBLIC_*`.

## Security test suite

```bash
npm run test:unit          # includes src/lib/security/*.test.ts
```

The suite covers IP spoofing/parsing, rate-limit buckets and degradation,
origin/CSRF decisions, SSRF ranges, image signatures, bounded body parsing,
session signing/tampering/revocation, and environment validation.

## Reporting a vulnerability

Do not open a public issue for a suspected vulnerability. Contact the
maintainer privately with reproduction steps, affected version and impact.
Please allow time for a fix before disclosure.

## Review checklist for contributors

- New mutation route: `rateLimitGuard` → `authenticateAPI` (with roles) →
  `parseJsonBody`/`readJsonValue` → ownership check → Prisma.
- Never read identity, role or ownership from the request body.
- Never return `error.message`, stack traces or database details.
- Use `safeFetch` for any external URL; add the host to the allow-list.
- Keep `NEXT_PUBLIC_*` free of secrets; run `npm audit` before release.
