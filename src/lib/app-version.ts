// The oldest app version the server still serves (PLAN.md Phase 16).
// Every API request carries the app's version; when the server is set to
// refuse older ones (MIN_APP_VERSION), it answers 426 and the app shows
// "Update the app" instead of failing on an API that changed. Shared by
// the app and the API (no React Native imports).

export const APP_VERSION_HEADER = "x-app-version";

/** The answer an outdated build gets (HTTP 426). */
export type UpdateRequired = { error: "update_required"; minimumVersion: string };

const VERSION = /^\d+(\.\d+){0,2}$/;

export const isVersion = (value: unknown): value is string =>
  typeof value === "string" && VERSION.test(value.trim());

/** Numeric, part by part: "1.10.0" is after "1.9.3"; missing parts are 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.trim().split(".").map(Number);
  const pb = b.trim().split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

/** Whether `version` is too old for `minimum`; an unreadable one isn't refused. */
export function isOutdated(version: string | null, minimum: string | null) {
  if (!isVersion(version) || !isVersion(minimum)) return false;
  return compareVersions(version, minimum) < 0;
}
