import assert from "node:assert/strict";
import test from "node:test";

import {
  appleAttemptKey,
  appleSheetClosed,
  appleStopReason,
} from "@/lib/auth/apple";

test("closing the sheet with nothing open is silent", () => {
  const client = { signUp: { id: null }, signIn: { id: null } };
  const before = appleAttemptKey(client);
  assert.equal(
    appleSheetClosed(before, { signUp: { status: null }, signIn: {} }),
    true,
  );
});

test("closing the sheet over an unfinished email sign-up is silent", () => {
  const before = appleAttemptKey({ signUp: { id: "su_email" } });
  assert.equal(
    appleSheetClosed(before, {
      signUp: { id: "su_email", status: "missing_requirements" },
    }),
    true,
  );
});

test("closing the sheet after an earlier stopped attempt is silent", () => {
  const before = appleAttemptKey({ signUp: { id: "su_apple" } });
  assert.equal(
    appleSheetClosed(before, {
      signUp: {
        id: "su_apple",
        status: "missing_requirements",
        missingFields: ["username"],
      },
    }),
    true,
  );
});

test("a new sign-up stopped at missing_requirements is not a closed sheet", () => {
  const before = appleAttemptKey({ signUp: { id: "su_email" } });
  assert.equal(
    appleSheetClosed(before, {
      signUp: { id: "su_apple", status: "missing_requirements" },
    }),
    false,
  );
});

test("a new sign-in without a session is not a closed sheet", () => {
  const before = appleAttemptKey({});
  assert.equal(
    appleSheetClosed(before, {
      signUp: { id: "su_apple", status: "missing_requirements" },
      signIn: { id: "si_apple", status: "needs_client_trust" },
    }),
    false,
  );
});

test("Clerk not loaded yet is reported, not silent", () => {
  assert.equal(appleSheetClosed(appleAttemptKey(undefined), {}), false);
});

test("the Sentry reason names statuses and fields only", () => {
  assert.equal(
    appleStopReason({
      signUp: {
        id: "su_apple",
        status: "missing_requirements",
        missingFields: ["username", "first_name"],
      },
    }),
    "Apple sign-in stopped: sign-up missing_requirements (missing: username, first_name), sign-in none",
  );
});
