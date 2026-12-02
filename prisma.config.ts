import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations and introspection should use a direct (non-pooled) connection.
const migrationUrl =
    process.env.POSTGRES_URL ??
    process.env.PRISMA_DATABASE_URL ??
    process.env.DATABASE_URL;

export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: {
        path: "prisma/migrations",
    },
    datasource: {
        url: migrationUrl,
        shadowDatabaseUrl: process.env.DIRECT_URL,
    },
});
