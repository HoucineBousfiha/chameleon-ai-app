import { router } from "expo-router";
import type { TFunction } from "i18next";
import { Alert } from "react-native";

import type {
  CostChanged,
  DailyLimit,
  PaymentRequired,
} from "@/lib/billing/model";
import { showToast } from "@/lib/toast";

// What every paid AI feature does when the server says no (402), that it
// costs more than shown (409) or that the day's AI ceiling is reached
// (429): the same screens, the same question and the same notice.

/** No plan: the paywall. Subscribed but out of credits: wait or buy a pack. */
export function openPayment(reason: PaymentRequired["reason"]) {
  if (reason === "subscription_required") router.push("/paywall");
  else router.push("/credits?reason=out");
}

/** A decision, so a native dialog (AGENTS.md rule 6). */
export function confirmCost(t: TFunction, cost: number) {
  return new Promise<boolean>((resolve) =>
    Alert.alert(
      t("billing.cost.changedTitle"),
      t("billing.cost.changedBody", { cost }),
      [
        { text: t("common.cancel"), style: "cancel", onPress: () => resolve(false) },
        { text: t("billing.cost.continue"), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

/**
 * The day's AI ceiling was reached: a "not yet" with nothing to decide, so
 * an info toast (AGENTS.md rule 6), with about how long until it opens.
 */
export function showDailyLimit(t: TFunction, retryAfterS: number) {
  const hours = Math.max(1, Math.ceil(retryAfterS / 3600));
  showToast(t("billing.dailyLimit", { hours }), "info");
}

/** A paid request's answer: started, or why not. */
export type PaidOutcome<T> =
  | { result: "ok"; value: T }
  | { result: "payment-required"; payment: PaymentRequired }
  | { result: "cost-changed"; cost: number }
  | { result: "daily-limit"; retryAfterS: number }
  | { result: "failed"; status: number | null };

/** Reads a 402 / 409 / 429 billing answer; null when it's something else. */
export async function paymentAnswer(
  response: Response,
): Promise<PaidOutcome<never> | null> {
  if (![402, 409, 429].includes(response.status)) return null;
  const body = (await response.clone().json().catch(() => null)) as
    | PaymentRequired
    | CostChanged
    | DailyLimit
    | null;
  if (response.status === 429 && body?.error === "daily_limit") {
    return { result: "daily-limit", retryAfterS: body.retryAfterS };
  }
  if (response.status === 402 && body?.error === "payment_required") {
    return { result: "payment-required", payment: body };
  }
  if (response.status === 409 && body?.error === "cost_changed") {
    return { result: "cost-changed", cost: body.cost };
  }
  return null;
}

/**
 * Runs a paid request with the cost shown: if the cost went up, asks once
 * and sends again with the new cost; if it isn't paid for, opens the
 * paywall or the credits screen. Returns the value, or null when it didn't
 * start (the caller reports a "failed" itself).
 */
export async function payAndSend<T>(
  t: TFunction,
  expectedCost: number | null,
  send: (expectedCost: number | null) => Promise<PaidOutcome<T>>,
): Promise<PaidOutcome<T>> {
  let outcome = await send(expectedCost);
  if (outcome.result === "cost-changed") {
    if (!(await confirmCost(t, outcome.cost))) return outcome;
    outcome = await send(outcome.cost);
  }
  if (outcome.result === "payment-required") openPayment(outcome.payment.reason);
  if (outcome.result === "daily-limit") showDailyLimit(t, outcome.retryAfterS);
  return outcome;
}
