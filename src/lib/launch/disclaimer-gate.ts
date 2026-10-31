import { router } from "expo-router";

// Shows the disclaimer sheet (src/app/disclaimer-update.tsx) and waits for
// the answer: "capture" before saving a recording made from a shortcut
// while onboarding isn't finished, "update" when its text has changed since
// it was accepted. One request at a time; a newer one answers the older
// one "no".

export type DisclaimerReason = "capture" | "update";

let pending: ((accepted: boolean) => void) | null = null;

export function askForDisclaimer(reason: DisclaimerReason): Promise<boolean> {
  settleDisclaimer(false);
  return new Promise((resolve) => {
    pending = resolve;
    router.push({ pathname: "/disclaimer-update", params: { reason } });
  });
}

/** The sheet's answer (also "no" when it closes without one). */
export function settleDisclaimer(accepted: boolean) {
  const resolve = pending;
  pending = null;
  resolve?.(accepted);
}
