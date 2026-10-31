import { router } from "expo-router";
import type { TFunction } from "i18next";
import { Alert } from "react-native";

import type { CostChanged, PaymentRequired } from "@/lib/billing/model";

// What every paid AI feature does when the server says no (402) or that it
// costs more than shown (409): the same screens and the same question.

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

/** A paid request's answer: started, or why not. */
export type PaidOutcome<T> =
  | { result: "ok"; value: T }
  | { result: "payment-required"; payment: PaymentRequired }
  | { result: "cost-changed"; cost: number }
  | { result: "failed"; status: number | null };

/** Reads a 402 / 409 billing answer; null when it's something else. */
export async function paymentAnswer(
  response: Response,
): Promise<PaidOutcome<never> | null> {
  if (response.status !== 402 && response.status !== 409) return null;
  const body = (await response.clone().json().catch(() => null)) as
    | PaymentRequired
    | CostChanged
    | null;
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
  return outcome;
}
