import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import * as schema from "@/server/db/schema";
import { serverEnv } from "@/server/env";

// Neon over HTTP: no connection pool to manage, works in any server runtime.
// Created on first use so importing this file never needs the database.
let instance: ReturnType<typeof create> | null = null;

function create() {
  return drizzle(neon(serverEnv("DATABASE_URL")), { schema });
}

export function db() {
  instance ??= create();
  return instance;
}
