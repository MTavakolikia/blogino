# Blogino

A Next.js 16 blog with Prisma 7 and PostgreSQL. Production uses Vercel/Prisma
Postgres and Vercel Blob; local development falls back to the bundled Postgres
cluster when no hosted URL is configured.

## Local setup

```bash
npm install
cp .env.example .env   # then adjust the values if needed
npm run db             # start the bundled Postgres cluster (keep this running)
npm run dev            # http://localhost:3000
```

`npm run dev` starts the local database automatically if it is not already
listening, so a separate `npm run db` is usually unnecessary. The data lives in
`.pgdata/`; delete that directory to reset it. Apply migrations and seed data
with:

```bash
npm run migrate
npm run seed
```

If the database is not reachable, pages now show a friendly
"Articles are temporarily unavailable" notice instead of a raw
`PrismaClientKnownRequestError`, and the full error is still logged on the
server.

### Vercel database and file storage

The app reads its hosted connection strings from the variables added by the
Vercel/Prisma Postgres integration:

- `DATABASE_URL_POOLED` — used by the app at runtime (serverless-friendly).
- `POSTGRES_URL` / `PRISMA_DATABASE_URL` — direct connections used by
  migrations and the seed script.
- `BLOB_READ_WRITE_TOKEN` — required for profile image uploads to Vercel Blob.

When `DATABASE_URL_POOLED` or `POSTGRES_URL` is set, `npm run dev` skips the
local database. To use the bundled Postgres cluster instead, unset those
variables and keep `DATABASE_URL` pointed at `localhost:54322`.

### Demo accounts

`npm run seed` creates one login per access level using the credentials from
`.env` (see `.env.example`). Change these values and re-run the seed to use your
own. The username is the email entered at `/login`.

| Access | Username                   | Password                  | Can do                                  |
| ------ | -------------------------- | ------------------------- | --------------------------------------- |
| ADMIN  | `admin@blogino.example`    | `Admin@Blogino2026!`      | Everything, including user management   |
| AUTHOR | `maya@blogino.example`     | `Author@Blogino2026!`     | Create and edit posts                   |
| USER   | `harper@reader.example`    | `Reader@Blogino2026!`     | Like, save and comment on posts         |

All other seeded accounts keep the shared fallback password `Password123!`.

## Scripts

| Command             | Description                                      |
| ------------------- | ------------------------------------------------ |
| `npm run dev`       | Start database (if needed) and the dev server    |
| `npm run build`     | Generate Prisma Client and build the app         |
| `npm start`         | Serve the production build                       |
| `npm run db`        | Start the local Postgres cluster                 |
| `npm run db:stop`   | Stop the local Postgres cluster                  |
| `npm run migrate`   | Apply Prisma migrations                          |
| `npm run seed`      | Seed the database                                |
| `npm run test:unit` | Run Vitest unit tests                            |
| `npm run test:e2e`  | Run Playwright tests against a production server |
| `npm test`          | Run unit and end-to-end tests                    |

Playwright uses the locally installed Google Chrome. `npm run test:e2e` builds
the app first, then starts `npm run start` on port 3100 automatically.

## Security

See [SECURITY.md](./SECURITY.md) for the controls, [SECURITY_AUDIT.md](./SECURITY_AUDIT.md)
for the audit and residual risks, [SECURITY_DEPLOYMENT.md](./SECURITY_DEPLOYMENT.md)
for Nginx/Redis/CDN hardening, and [docs/RATE_LIMITING.md](./docs/RATE_LIMITING.md)
for rate-limit policies. The health probe is GET /api/health (200 ok, 503
when the database is unreachable).
