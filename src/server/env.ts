// Server-only configuration, read lazily so a route fails with a clear
// message naming the missing variable (never its value) instead of an obscure
// error deep in a library. Never import this from app code.

type ServerEnvKey =
  | "DATABASE_URL"
  | "CLERK_SECRET_KEY"
  | "CLERK_WEBHOOK_SIGNING_SECRET"
  | "OPENAI_API_KEY";

// Keys that are easy to paste into the wrong slot: Clerk shows both on
// nearby dashboard pages and they look alike.
const EXPECTED_PREFIX: Partial<Record<ServerEnvKey, string>> = {
  CLERK_SECRET_KEY: "sk_",
  CLERK_WEBHOOK_SIGNING_SECRET: "whsec_",
  OPENAI_API_KEY: "sk-",
};

export function serverEnv(key: ServerEnvKey): string {
  const value = process.env[key]?.trim();
  if (!value) {
    throw new Error(
      `Missing server environment variable ${key} (see .env.example)`,
    );
  }
  const prefix = EXPECTED_PREFIX[key];
  if (prefix && !value.startsWith(prefix)) {
    throw new Error(
      `Server environment variable ${key} should start with "${prefix}" (see .env.example)`,
    );
  }
  return value;
}
