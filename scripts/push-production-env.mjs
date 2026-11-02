// Uploads .env.prod.local to EAS's "production" environment, each
// variable with the visibility it needs (release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md,
// section 4.9): EXPO_PUBLIC_ ones and plain settings are readable, server keys
// are "sensitive" (EAS Hosting can't deploy "secret" ones), and the Sentry
// token, used only while building, is "secret". Values still written <like
// this> are skipped.
//
//   node scripts/push-production-env.mjs [path]

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const path = process.argv[2] ?? ".env.prod.local";

// Development-only settings that must never reach production.
const FORBIDDEN = [
  "INNGEST_DEV",
  "ENABLE_MOCK_PURCHASES",
  "BILLING_PROVIDER",
  "EMAIL_TEST_RECIPIENT",
  "EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY",
  "REVENUECAT_V2_API_KEY",
  "UNSPLASH_ACCESS_KEY",
  "IOS_PUSH",
  "IOS_DATA_PROTECTION",
];
// Development keys and tunnels pasted into the wrong file.
const DEV_VALUE = /^(pk_test_|sk_test_)|ngrok|localhost|router\.project-osrm\.org/;
const PLAIN = new Set([
  "SENTRY_ENVIRONMENT",
  "SENTRY_ORG",
  "SENTRY_PROJECT",
  "API_ORIGIN",
  "APP_LINKS_URL",
  "INNGEST_SERVE_ORIGIN",
  "RESEND_FROM",
  "APP_STORE_ID",
  "MIN_APP_VERSION",
]);
const BUILD_ONLY = new Set(["SENTRY_AUTH_TOKEN"]);

function visibilityOf(name) {
  if (BUILD_ONLY.has(name)) return "secret";
  if (name.startsWith("EXPO_PUBLIC_") || PLAIN.has(name)) return "plaintext";
  return "sensitive";
}

const entries = [];
for (const line of readFileSync(path, "utf8").split("\n")) {
  const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (!match) continue;
  const [, name, raw] = match;
  const value = raw.replace(/^"(.*)"$/, "$1");
  if (FORBIDDEN.includes(name)) {
    console.error(`✗ ${name} is for development only. Remove it from ${path}.`);
    process.exit(1);
  }
  if (!value || /^<.*>$/.test(value)) {
    console.log(`– ${name}: skipped (not filled in yet)`);
    continue;
  }
  if (DEV_VALUE.test(value)) {
    console.error(`✗ ${name} holds a development value. Fix it in ${path}.`);
    process.exit(1);
  }
  entries.push({ name, value });
}

let failed = 0;
for (const { name, value } of entries) {
  const visibility = visibilityOf(name);
  const result = spawnSync(
    "npx",
    ["eas-cli@latest", "env:set", "--environment", "production", "--name", name, "--value", value, "--visibility", visibility, "--non-interactive"],
    { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8" },
  );
  if (result.status === 0) {
    console.log(`✓ ${name} (${visibility})`);
  } else {
    failed++;
    console.error(`✗ ${name}: ${result.stderr.trim().split("\n").pop()}`);
  }
}

console.log(failed ? `\n${failed} failed.` : `\nDone: ${entries.length} variables in EAS "production".`);
process.exit(failed ? 1 : 0);
