# Security deployment guide

This guide is for operators running Blogino in production. It is intentionally
incremental: apply the low-risk items first, then the network changes, then the
strict policies. Nothing here requires downtime if applied in that order.

## 0. Checklist

- [ ] HTTPS-only origin behind a reverse proxy or CDN
- [ ] Redis configured (`REDIS_URL`) and reachable only from the app
- [ ] Strong `JWT_SECRET` (≥ 32 random bytes, base64url)
- [ ] `TRUST_PROXY_HOPS` matches the real proxy chain
- [ ] `NEXT_PUBLIC_SITE_URL` set to the public HTTPS origin
- [ ] Security headers verified on a document and an API response
- [ ] Rate limits verified (including Redis-down behaviour)
- [ ] Backups and log shipping configured
- [ ] Alerting on 5xx, 429 spikes and `*.denied` security events

## 1. Environment variables

Required:

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` (or `DATABASE_URL_POOLED`/`POSTGRES_URL`) | PostgreSQL connection |
| `DIRECT_URL` | Migrations/seeding |
| `JWT_SECRET` | Session signing; ≥ 32 chars in production |
| `NEXT_PUBLIC_SITE_URL` | Canonical HTTPS origin; used by origin checks |

Strongly recommended:

| Variable | Purpose |
|----------|---------|
| `REDIS_URL` | Distributed rate limiting (`rediss://` in production) |
| `TRUST_PROXY_HOPS` | Number of proxies appending `X-Forwarded-For` (usually `1`) |
| `RATE_LIMIT_FAIL_MODE` | `memory` (default) or `deny` |
| `SECURITY_ALERT_WEBHOOK` | Receives denied/error security events |

Optional tuning: `ALLOWED_ORIGINS`, `SESSION_DAYS`, `SESSION_REMEMBER_DAYS`,
`MAX_JSON_BODY_BYTES`, `MAX_UPLOAD_BODY_BYTES`, `MAX_IMAGE_BYTES`,
`HSTS_MAX_AGE`, `HSTS_INCLUDE_SUBDOMAINS`, `HSTS_PRELOAD`, `CSP_REPORT_URI`,
`CSP_REPORT_ONLY`, `SECURITY_LOG_LEVEL`.

`src/lib/security/env.ts` validates these at startup. A production process with
the placeholder `JWT_SECRET`, no database URL, a malformed `REDIS_URL`, or a
secret-looking `NEXT_PUBLIC_*` variable **will refuse to start**.

## 2. Linux host hardening

- Run the app as a dedicated unprivileged user; never as root.
- Keep the OS and Node.js on supported patch releases.
- Enable a host firewall: only 22 (restricted), 80 and 443 are public. Redis
  and PostgreSQL listen on loopback or a private network only.
- Use `systemd` with `NoNewPrivileges=true`, `PrivateTmp=true`,
  `ProtectSystem=strict`, `ProtectHome=true`, and a writable
  `ReadWritePaths` for uploads if using local storage.
- Mount `/tmp` and the app's upload directory with `noexec,nosuid` where the
  platform allows it.
- Enable automatic security updates, fail2ban/SSH rate limiting, and
  unattended reboots.
- Forward application logs (`stdout` JSON) and Nginx logs to a central store.

## 3. Nginx reverse proxy

The app reads the client address from the right-most trusted `X-Forwarded-For`
entry. Nginx must **append** the real peer address and must not pass a
client-supplied chain through untouched.

```nginx
# /etc/nginx/conf.d/blogino.conf
limit_req_zone $binary_remote_addr zone=blogino_api:10m rate=20r/s;
limit_conn_zone $binary_remote_addr zone=blogino_conn:10m;

upstream blogino_upstream {
    server 127.0.0.1:3000;
    keepalive 32;
}

server {
    listen 80;
    server_name blogino.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name blogino.example.com;

    ssl_certificate     /etc/letsencrypt/live/blogino.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/blogino.example.com/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    ssl_session_cache   shared:SSL:10m;

    client_max_body_size 8m;
    server_tokens off;

    # Do not let clients override the address chain.
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-Host  $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Host              $host;

    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "DENY" always;

    location /api/ {
        limit_req zone=blogino_api burst=40 nodelay;
        limit_conn blogino_conn 20;
        proxy_pass http://blogino_upstream;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
    }

    location / {
        proxy_pass http://blogino_upstream;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_read_timeout 60s;
    }
}
```

Set `TRUST_PROXY_HOPS=1` with this single proxy. If you add a CDN in front,
set it to `2` and make sure the CDN appends the client address to
`X-Forwarded-For` (do not use a header the client can set).

> **Do not** set `proxy_set_header X-Forwarded-For $http_x_forwarded_for;` —
> that forwards an attacker-controlled chain and defeats the rate limiter.

### Static files

Serve `/_next/static` and `/uploads` directly from Nginx with long cache times.
Do not serve `/uploads` with a content type that can execute; keep
`X-Content-Type-Options: nosniff` and avoid `*.svg` uploads (the app rejects
them).

## 4. Redis

- Use a managed Redis with TLS (`rediss://`) or bind Redis to a private
  interface/firewall.
- Require a password; never expose `6379` to the internet.
- Set `maxmemory` and an eviction policy that does not delete keys needed by
  rate limiting aggressively (`volatile-ttl` is fine; rate-limit keys have
  short TTLs).
- Monitor latency and evictions. The app degrades after a failed command and
  re-tries after a 30s cooldown.
- `RATE_LIMIT_FAIL_MODE=deny` makes sensitive operations return `503` during
  an outage. Use it only if you prefer rejection over degraded limits.
- Test failover: stop Redis, confirm the app answers (memory mode) or returns
  `503` (deny mode) with `Retry-After`, then restart Redis and confirm normal
  limits resume.

## 5. CDN / WAF

Put a CDN/WAF in front for DDoS absorption, bot management and caching of
static assets. Rules to enable:

- OWASP Core Rule Set (paranoia level 1–2) in blocking mode after a staging
  soak.
- Rate limits on `/api/auth/*` (credential stuffing), `/api/newsletter` and
  any write endpoint.
- Block known bad user agents and geographic regions you do not serve.
- Bot challenge on `/api/auth/login` and `/api/auth/forgot-password`.
- Enforce HTTPS and HSTS at the edge.
- **Do not cache** `/api/*`, `/dashboard/*`, or anything with `Set-Cookie`.
- Preserve `Origin`, `Referer` and `Sec-Fetch-Site` headers. A WAF that strips
  them will break CSRF enforcement (the app rejects origin-less authenticated
  mutations in production).

If the CDN adds a hop, update `TRUST_PROXY_HOPS` and re-test IP extraction. A
wrong value either buckets every client together or trusts a spoofable value.

## 6. Verify the deployment

```bash
# Liveness/readiness (200 = ok, 503 = database unreachable)
curl -s https://blogino.example.com/api/health

# Headers on a document
curl -sI https://blogino.example.com/ | findstr /I "content-security-policy strict-transport x-content-type x-frame-options referrer-policy cross-origin"

# CSRF: a cross-site mutation must be rejected
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://blogino.example.com/api/newsletter \
  -H "Origin: https://evil.example" -H "Content-Type: application/json" \
  -d '{"email":"a@b.co"}'
# expect 403

# Rate limit: repeat a limited endpoint and expect 429 + Retry-After
for ($i=0; $i -lt 15; $i++) { curl -s -o NUL -w "%{http_code} " -X POST https://blogino.example.com/api/auth/login -H "Content-Type: application/json" -d '{"email":"nobody@example.com","password":"wrong"}' }
```

Additional staging-only dynamic tests:

| Test | How | Expected |
|------|-----|----------|
| SQL injection | `?q=' OR 1=1--`, `?id=1'` | 400/404, no SQL error |
| XSS | store `<img src=x onerror=alert(1)>` in a comment/profile | escaped or sanitised, no execution |
| CSRF | cross-origin POST with cookies | 403 |
| SSRF | any future URL-fetch feature with `http://169.254.169.254` | rejected |
| IDOR | request another user's post/comment/media id | 403/404 |
| Open redirect | `/login?next=https://evil.example` | stays on-site |
| Path traversal | `/api/posts/category/..%2f..%2fetc%2fpasswd` | 404 |
| Oversized body | > 1 MB JSON / > 8 MB upload | 413 |
| Brute force | repeated bad logins | 429 + `Retry-After` |
| Redis down | stop Redis, repeat limited requests | degraded 429/503, no 500 crash |

Do not run destructive or high-volume tests against production. Use staging
with production-like configuration.

## 7. Monitoring and alerting

- Ship the JSON security log (stdout) to your log platform. Each line has
  `event`, `level`, `outcome`, `requestId`, and (where relevant) `userId`.
- Alert on:
  - spikes in `auth.login_failed.denied`, `csrf.denied`, `rate_limit.denied`;
  - any `*.failure` events (Redis, database, auth verification);
  - 5xx rate above baseline;
  - `RATE_LIMIT_UNAVAILABLE` (fail-closed mode).
- Configure `SECURITY_ALERT_WEBHOOK` to receive denied/error events if you do
  not have a log-based alerting pipeline. The payload is redacted.
- Keep the `x-request-id` header in responses so a user report can be correlated
  with server logs.

## 8. Incident response

1. **Contain**: if credentials may be compromised, rotate `JWT_SECRET`
   (invalidates every session), rotate the database and Redis credentials, and
   revoke `BLOB_READ_WRITE_TOKEN`.
2. **Preserve evidence**: export logs for the affected window and keep the
   `requestId`s. Do not delete the database.
3. **Assess**: identify affected accounts, roles and data. Check audit log
   entries for role changes, deletions and settings updates.
4. **Eradicate**: deploy the fix, then re-run the staging security tests.
5. **Recover**: restore from a verified backup if integrity is in doubt; force
   password resets for affected accounts.
6. **Notify**: follow your legal/regulatory obligations and inform affected
   users.
7. **Learn**: add a regression test and a detection rule for the failure mode.

### Emergency: lockout recovery

If an administrator is locked out:

- Do not disable auth globally. Reset the password with a one-off script that
  writes an Argon2id hash, or promote an existing account directly in the
  database with an audited SQL statement.
- Rotating `JWT_SECRET` logs everyone out; use it only when session compromise
  is suspected.

## 9. Backups

- Encrypt database backups and store them off-host with a retention policy.
- Test a restore at least quarterly.
- Back up uploaded media (or rely on Vercel Blob's durability).
- Back up the Nginx/TLS configuration and the environment variable set in a
  secret manager (never in git).
