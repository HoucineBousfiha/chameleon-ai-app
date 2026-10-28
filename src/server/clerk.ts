import { createClerkClient } from "@clerk/backend";

import { serverEnv } from "@/server/env";

// Clerk Backend API client (server only: holds the secret key).
let client: ReturnType<typeof createClerkClient> | null = null;

export function clerk() {
  client ??= createClerkClient({ secretKey: serverEnv("CLERK_SECRET_KEY") });
  return client;
}
