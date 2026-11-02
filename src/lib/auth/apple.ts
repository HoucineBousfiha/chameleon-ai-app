// Reads the result of Clerk's native Apple flow (iOS). When the person closes
// the sheet, the hook answers with no session and no error, and hands back
// whatever attempt was already open: an unfinished email sign-up says
// "missing_requirements" too. So status alone can't tell "closed the sheet"
// from "Apple said yes but Clerk stopped": only a new attempt can.

type Attempt = {
  signUp?: { id?: string | null } | null;
  signIn?: { id?: string | null } | null;
};

type AppleResult = {
  signUp?: {
    id?: string | null;
    status?: string | null;
    missingFields?: string[];
  } | null;
  signIn?: { id?: string | null; status?: string | null } | null;
};

/** Which sign-up and sign-in attempts are open right now. */
export function appleAttemptKey(attempt: Attempt | null | undefined): string {
  return `${attempt?.signUp?.id ?? ""}/${attempt?.signIn?.id ?? ""}`;
}

/**
 * For a result without a session: true when nothing happened at Clerk, so the
 * person closed the sheet. No sign-up object means Clerk hadn't loaded yet, and
 * the sheet never opened: that one is reported.
 */
export function appleSheetClosed(before: string, result: AppleResult): boolean {
  return !!result.signUp && appleAttemptKey(result) === before;
}

/** For Sentry when Clerk stopped the flow. Statuses and field names only. */
export function appleStopReason({ signUp, signIn }: AppleResult): string {
  const missing = signUp?.missingFields?.join(", ") || "none";
  return `Apple sign-in stopped: sign-up ${signUp?.status ?? "none"} (missing: ${missing}), sign-in ${signIn?.status ?? "none"}`;
}
