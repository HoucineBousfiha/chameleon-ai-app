import { defineConfig } from "drizzle-kit";

// Used by drizzle-kit only (npm run db:generate / db:migrate / db:studio).
// Run them with the .env loaded, e.g. `npm run db:migrate`.
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set (see .env)");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
