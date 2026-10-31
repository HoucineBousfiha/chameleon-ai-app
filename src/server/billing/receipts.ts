import type { AppLanguage } from "@/i18n/languages";
import { packOf, planInfo, planOf } from "@/server/billing/config";
import { accountOf, type ProcessOutcome, type RcEvent } from "@/server/billing/webhook";
import { billingEmail, type BillingEmailKind } from "@/server/email/billing-email";
import type { OutgoingEmail } from "@/server/email/resend";

// Which RevenueCat events get an email, and sending it. Only verified,
// processed events (src/server/billing/webhook.ts): never what the app says.
// Each event emails at most once (Resend idempotency key = event id).

export type ReceiptDeps = {
  accountEmail(userId: string): Promise<string | null>;
  language(userId: string): Promise<AppLanguage | null>;
  mailer: { send(email: OutgoingEmail): Promise<{ id: string }> };
  assetsEndpoint: string;
  openLink(path: string, language: AppLanguage): string | null;
};

/** The email an event calls for, or null. */
export function receiptKind(event: RcEvent, outcome: ProcessOutcome): BillingEmailKind | null {
  if (outcome.status !== "processed") return null;
  const plan = planOf(event.productId);
  const pack = packOf(event.productId);
  switch (event.type) {
    case "INITIAL_PURCHASE":
      return plan ? "subscribed" : null;
    case "RENEWAL":
      return plan ? "renewed" : null;
    case "NON_RENEWING_PURCHASE":
      // Granted now, or already by the app's sync: a real purchase either way.
      return pack && outcome.outcome.startsWith("top_up:") ? "credits" : null;
    case "CANCELLATION":
      if (event.cancelReason === "CUSTOMER_SUPPORT") return plan || pack ? "refunded" : null;
      if (event.cancelReason === "UNSUBSCRIBE") return plan ? "cancelled" : null;
      return null;
    case "BILLING_ISSUE":
      return plan ? "billing_issue" : null;
    default:
      return null;
  }
}

export type SendOutcome = "sent" | "no_account" | "no_verified_email";

export async function sendBillingEmail(
  deps: ReceiptDeps,
  event: RcEvent,
  kind: BillingEmailKind,
): Promise<SendOutcome> {
  const userId = accountOf(event);
  if (!userId) return "no_account";
  const to = await deps.accountEmail(userId);
  if (!to) return "no_verified_email";
  const language = (await deps.language(userId).catch(() => null)) ?? "en";
  const plan = planOf(event.productId);
  const pack = packOf(event.productId);
  const email = billingEmail({
    kind,
    language,
    plan: plan?.plan ?? null,
    credits: plan ? planInfo(plan.plan).allowance : (pack?.credits ?? null),
    amount:
      event.price !== null && event.currency
        ? { value: event.price, currency: event.currency }
        : null,
    purchasedAt: event.purchasedAt,
    until: kind === "billing_issue" ? event.graceUntil : event.expirationAt,
    store: event.store,
    orderId: event.transactionId,
    account: to,
    test: event.environment === "SANDBOX" || event.store === "TEST_STORE",
    assetsEndpoint: deps.assetsEndpoint,
    link: deps.openLink("/settings/plan", language),
  });
  await deps.mailer.send({ to, ...email, idempotencyKey: `billing-email-${event.id}` });
  return "sent";
}
