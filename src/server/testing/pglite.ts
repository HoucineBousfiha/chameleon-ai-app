/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

import * as schema from "@/server/db/schema";

// A real Postgres (PGlite, in memory) with every migration in drizzle/
// applied, for tests of code whose logic lives in SQL (the credit ledger's
// functions). No network, nothing shared between tests. Call `close()`
// when done, or the test process never exits.

export async function testDatabase() {
  const client = new PGlite();
  const dir = join(process.cwd(), "drizzle");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const statement of readFileSync(join(dir, file), "utf8").split(
      "--> statement-breakpoint",
    )) {
      if (statement.trim()) await client.exec(statement);
    }
  }
  return { db: drizzle(client, { schema }), close: () => client.close() };
}
