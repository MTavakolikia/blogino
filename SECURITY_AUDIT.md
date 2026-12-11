# Security audit

Date: 2026-12-10
Scope: the Next.js application in this repository (routes, auth, data access,
uploads, headers, rate limiting, dependencies, configuration).
Method: manual code review, targeted static searches, `npm audit`, unit tests,
production build.

This is a record of what was reviewed and changed. It is not a claim that the
application is vulnerability-free.

## Summary

The application already had several good properties: Prisma (parameterised
queries, no raw SQL), HttpOnly session cookies, server-side role checks in the
proxy and route handlers, sanitised article HTML, Zod validation on many
routes, and generic error envelopes in shared helpers.

The main weaknesses were inconsistent enforcement: some routes skipped
validation or returned driver messages, upload validation trusted the client
MIME type, the password reset limiter used a spoofable IP, there were no
security headers, and several mutations had no rate limiting at all.

## Findings and remediation

| # | Severity | Finding | Status |
|---|----------|---------|--------|
| 1 | High | No `Content-Security-Policy` or other security headers; framework version advertised. | **Fixed** — nonce CSP + full header set in `src/proxy.ts` and `next.config.ts`; `poweredByHeader: false`. |
| 2 | High | Rate limiting was in-memory and only on forgot-password; it trusted the left-most `X-Forwarded-For`, so a client could rotate a spoofed IP. | **Fixed** — distributed Redis limiter, trusted-proxy-aware IP extraction, per-endpoint policies. |
| 3 | High | Upload validation trusted `File.type`/filename; an attacker could upload a non-image with `image/png`. | **Fixed** — magic-byte validation, server-chosen extension, path assertion, size cap. |
| 4 | High | Password reset/change did not revoke existing sessions; a stolen token survived a reset. | **Fixed** — JWT password fingerprint; reset/change invalidates older tokens. |
| 5 | Medium | Login used bcrypt only and did not equalise timing for unknown emails. | **Fixed** — Argon2id with bcrypt fallback/rehash; dummy-hash verification for unknown accounts. |
| 6 | Medium | Several handlers returned `details: error.message` (view, dashboard stats, newsletter, SEO, categories, posts/category). | **Fixed** — generic `{ error, code }` responses; server details stay in logs. |
| 7 | Medium | No CSRF defence beyond `SameSite`; cross-site mutations were accepted if the browser sent cookies. | **Fixed** — `Origin`/`Referer`/`Sec-Fetch-Site` validation in the proxy; origin-less authenticated mutations rejected in production. |
| 8 | Medium | Newsletter subscription had no rate limit and weak email validation (regex only). | **Fixed** — policy `newsletter`, Zod email schema, bounded body. |
| 9 | Medium | Mass assignment risk in user/post/category handlers reading raw JSON objects. | **Fixed** — bounded readers + Zod where practical and explicit field allow-lists; role/ownership fields are never taken from the body. |
| 10 | Medium | No startup validation of security-critical environment variables. | **Fixed** — `instrumentation.ts` aborts production on weak/missing `JWT_SECRET`, missing DB URL, malformed Redis URL, leaked `NEXT_PUBLIC_*` secrets. |
| 11 | Low | Dynamic route ids accepted arbitrary strings. | **Fixed** — `parseRouteId` on categories, comments, likes, media, users. |
| 12 | Low | Unbounded `findMany` on several list endpoints. | **Fixed** — bounded `take` values (assets, comments, saved posts, categories). |
| 13 | Low | Session cookie lacked `priority` and refresh semantics; logout used a hand-written `Set-Cookie` string. | **Fixed** — shared cookie helpers with `priority: high`, correct deletion. |
| 14 | Low | `console.info` printed a reset link in development; acceptable but easy to leak. | **Kept** — development-only convenience; production emits a structured event with no token. |
| 15 | Critical | Next.js 16.3.3 was affected by advisories including unauthenticated RCE in the Image Optimization API (SVG), RCE in `next/og` ImageResponse, RCE in `use cache`, SSRF in Image Optimization, and cache poisoning/leakage. The app uses `next/og` and the image optimizer, so these were reachable. | **Fixed** — upgraded to Next.js 16.5.1 (also picks up the patched `sharp`); `tsc`, unit tests and production build pass. |
| 16 | Critical | Unused OAuth scaffolding (`next-auth@5.0.0-beta.31` + `@auth/*`, `src/utils/authOptions.ts`, `src/providers/AuthProviders.tsx`) pulled in critical advisories with no fixed release (`@auth/core` homoglyph bypass, `next-auth` fail-open configuration check, `mongodb` driver SRV issue). None of it was wired into a route or page. | **Fixed** — removed the dead scaffolding and dependencies. Recoverable from git history if OAuth is added later; re-add only with a patched release. |

## Dependency audit

`npm audit --omit=dev` was run against the updated lockfile:

- **0 vulnerabilities in production dependencies.**
- Next.js upgraded from 16.3.3 to **16.5.1**, clearing the RCE, SSRF and cache
  advisories that affected 16.3.x.
- `zod` upgraded to **4.6.7**, clearing the constrained-collection memory
  exhaustion advisory.
- `next-auth`/`@auth/*`/`@auth/mongodb-adapter` removed (unused dead code), which
  also removed the vulnerable `mongodb`, `cross-spawn` and `follow-redirects`
  chains.
- `overrides` in `package.json` pin patched transitive versions:
  `effect@^3.22.6`, `postcss-selector-parser@^6.1.5`, and `zod@^4.6.7` inside
  `@vercel/cli-config`.

Remaining advisories are **development-only** (`npm audit` includes dev
dependencies): `vitest@3.2.7` and its `@vitest/mocker`/`tinypool` chain. They
are not shipped to production and only matter when running tests on untrusted
input. Upgrade to `vitest@5` in a dedicated change (major version; re-check
`vitest.config.ts`) — do not use `npm audit fix --force` for production
dependencies, as it can cross major versions of Next/React.

Recommended follow-up:

1. Re-run `npm audit --omit=dev` in CI and fail on high/critical advisories.
2. Schedule the `vitest` 3 → 5 upgrade.
3. Keep the Next.js 16.x patch line current; re-run the full build/test suite
   on every upgrade.

## Verified-sound areas (no change required)

- No `"use server"` Server Actions exist; all mutations are Route Handlers with
  explicit auth.
- No raw SQL / `$queryRaw` usage in application code; Prisma parameterises.
- No `child_process`, `exec` or shell interpolation.
- No secrets in source or in `NEXT_PUBLIC_*`; only `.env.example` is tracked.
- Article rendering sanitises HTML; React escapes text by default.
- IDOR checks are database-backed for posts, comments, saved posts, media and
  profiles.
- Redirects are same-origin paths; no absolute or user-controlled host.

## Residual risks

- **Redis is optional.** Without `REDIS_URL`, limits are per instance and
  halved. This is safe but weaker under horizontal scaling. Configure Redis in
  production.
- **Registration reveals whether an email is already registered** (HTTP 409).
  Login and password reset are enumeration-resistant; registration is not,
  because there is no email-verification flow. If this matters for your threat
  model, add double opt-in and return a generic response, or rate-limit more
  aggressively.
- **Client-side profile cache.** `src/store/userStore.ts` caches display fields
  (name, avatar, role) in `sessionStorage` and a `sameSite=strict` cookie so the
  navbar renders instantly. It is never a security boundary; the server
  re-validates every request. It is now parsed defensively and marked `Secure`
  on HTTPS, but it is still readable by JavaScript.
- **Multipart upload memory.** JSON bodies are streamed with a hard cap, but
  `request.formData()` buffers the multipart upload before our size check (the
  declared `Content-Length` is rejected up front, and the magic-byte validator
  rejects oversized/unknown files). A chunked, undeclared multipart body can
  still consume memory up to the platform/proxy limit. Keep
  `client_max_body_size` and the platform body limit low.
- **Sanitised HTML** is the last line of XSS defence for article bodies; a
  sanitizer bypass is still conceivable. Keep the sanitizer and CSP updated,
  and consider a stricter allow-list if the editor feature set allows it.
- **No MFA / step-up authentication** for administrators. Recommended next.
- **No audit-log tamper protection**; the database is the trust boundary.
- **Password reuse** is not checked against breach corpora (e.g. Have I Been
  Pwned k-anonymity). Recommended as an optional enhancement.
- **Lint currently fails** in this environment because `typescript-eslint`
  does not support TypeScript 7.0. This is a tooling incompatibility, not a
  code finding; `tsc --noEmit` and `next build` pass.

## Verification performed

```bash
npx tsc --noEmit              # pass
npm run test:unit             # 123 tests pass (includes security suite)
npm run build                 # pass; Next.js 16.5.1, proxy recognized
npm audit --omit=dev          # 0 vulnerabilities in production dependencies
npm audit                     # only dev-only vitest advisories remain
```

Runtime smoke test (production build, local instance):

- `GET /login` → 200 with CSP (nonce), HSTS, `nosniff`, `DENY`,
  `strict-origin-when-cross-origin`, COOP and `x-request-id` headers.
- Cross-origin `POST /api/newsletter` → **403** (CSRF/origin gate).
- Repeated bad logins → `401, 401, 429, 429, …` (distributed limiter).
- `GET /api/health` → `200 {"status":"ok"}`.

Dynamic tests for SQL injection, XSS, CSRF, SSRF, IDOR, open redirect, path
traversal, oversized bodies and brute force are described in
[SECURITY_DEPLOYMENT.md](./SECURITY_DEPLOYMENT.md) and can be run against a
staging instance. They were not run against production.
