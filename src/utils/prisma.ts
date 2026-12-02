import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Prefer the pooled Vercel/Prisma Postgres URL for serverless queries, then the
// direct URL, and finally the local database URL for offline development.
const connectionString =
    process.env.DATABASE_URL_POOLED ??
    process.env.POSTGRES_URL ??
    process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error(
        "No database URL is set. Add DATABASE_URL_POOLED (or POSTGRES_URL) to .env, or start the local database with `npm run db`.",
    );
}

const globalForPrisma = globalThis as unknown as {
    prisma: PrismaClient | undefined;
};

const adapter = new PrismaPg({ connectionString });

export const prisma =
    globalForPrisma.prisma ??
    new PrismaClient({
        adapter,
        // Query logging is useful locally but far too noisy in production.
        log: process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"],
    });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
