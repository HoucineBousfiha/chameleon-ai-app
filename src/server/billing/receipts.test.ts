/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { receiptKind, sendBillingEmail, type ReceiptDeps } from "@/server/billing/receipts";
import { parseEvent, type RcEvent } from "@/server/billing/webhook";
import type { OutgoingEmail } from "@/server/email/resend";

// Purchase emails: which verified events send one, what it says, and that
// one event never emails twice. No network.

const PURCHASED = Date.parse("2026-11-01T10:00:00.000Z");

function event(type: string, fields: Record<string, unknown> = {}): RcEvent {
  const e = parseEvent({
    event: {
      id: `evt-${type}-${Math.random()}`,
      type,
      app_user_id: "user_alice",
      product_id: "chameleon_weekly",
      transaction_id: "2000000123456789",
      environment: "PRODUCTION",
      store: "APP_STORE",
      purchased_at_ms: PURCHASED,
      expiration_at_ms: PURCHASED + 7 * 86_400_000,
      price_in_purchased_currency: 1.99,
      currency: "USD",
      ...fields,
    },
  });
  assert.ok(e);
  return e;
}

const processed = { status: "processed" as const, outcome: "synced:weekly:true" };

function deps(overrides: Partial<ReceiptDeps> = {}) {
  const sent: OutgoingEmail[] = [];
  const d: ReceiptDeps = {
    accountEmail: async () => "alice@example.org",
    language: async () => "en",
    mailer: {
      async send(email) {
        sent.push(email);
        return { id: "re_1" };
      },
    },
    assetsEndpoint: "https://ik.imagekit.io/test",
    openLink: (path, language) => `https://app.example/open?to=${encodeURIComponent(path)}&l=${language}`,
    ...overrides,
  };
  return { d, sent };
}

describe("purchase emails", () => {
  it("picks the right email for each verified event", () => {
    assert.equal(receiptKind(event("INITIAL_PURCHASE"), processed), "subscribed");
    assert.equal(receiptKind(event("RENEWAL", { product_id: "chameleon_yearly" }), processed), "renewed");
    assert.equal(
      receiptKind(event("NON_RENEWING_PURCHASE", { product_id: "credits_large" }), {
        status: "processed",
        outcome: "top_up:granted",
      }),
      "credits",
    );
    assert.equal(
      receiptKind(event("CANCELLATION", { cancel_reason: "UNSUBSCRIBE" }), processed),
      "cancelled",
    );
    assert.equal(
      receiptKind(event("CANCELLATION", { cancel_reason: "CUSTOMER_SUPPORT", product_id: "credits_small" }), processed),
      "refunded",
    );
    assert.equal(receiptKind(event("BILLING_ISSUE"), processed), "billing_issue");
    // Nothing for the rest, or for events that weren't applied.
    assert.equal(receiptKind(event("EXPIRATION"), processed), null);
    assert.equal(receiptKind(event("CANCELLATION", { cancel_reason: "BILLING_ERROR" }), processed), null);
    assert.equal(receiptKind(event("INITIAL_PURCHASE"), { status: "ignored", outcome: "anonymous" }), null);
    assert.equal(receiptKind(event("INITIAL_PURCHASE", { product_id: "something_else" }), processed), null);
  });

  it("sends a professional receipt for a new subscription", async () => {
    const { d, sent } = deps();
    const e = event("INITIAL_PURCHASE");
    assert.equal(await sendBillingEmail(d, e, "subscribed"), "sent");
    const [email] = sent;
    assert.equal(email.to, "alice@example.org");
    assert.equal(email.subject, "Your Chameleon AI subscription is active");
    assert.equal(email.idempotencyKey, `billing-email-${e.id}`);
    for (const text of [
      "Chameleon AI Weekly",
      "$1.99",
      "Weekly, renews automatically",
      "10 AI credits every week",
      "November 1, 2026",
      "Next renewal: November 8, 2026",
      "App Store",
      "Order ID: 2000000123456789",
      "App Store also sends you its official receipt.",
      "to=%2Fsettings%2Fplan",
    ]) {
      assert.ok(email.text.includes(text), `missing: ${text}`);
    }
    assert.ok(email.html.includes('dir="ltr"'));
  });

  it("says what a credit pack added, in the person's language and currency", async () => {
    const { d, sent } = deps({ language: async () => "fr" });
    await sendBillingEmail(
      d,
      event("NON_RENEWING_PURCHASE", { product_id: "credits_medium", price_in_purchased_currency: 49, currency: "MAD" }),
      "credits",
    );
    const [email] = sent;
    assert.equal(email.subject, "Vos crédits IA ont été ajoutés");
    assert.ok(email.text.includes("15 crédits IA ajoutés, sans expiration"));
    assert.ok(email.text.includes("Achat unique"));
    assert.ok(/49[,.]00\s?MAD|MAD\s?49/.test(email.text), email.text);
  });

  it("is right to left in Arabic, and shows refunds as positive amounts", async () => {
    const { d, sent } = deps({ language: async () => "ar" });
    await sendBillingEmail(
      d,
      event("CANCELLATION", { cancel_reason: "CUSTOMER_SUPPORT", price_in_purchased_currency: -1.99 }),
      "refunded",
    );
    const [email] = sent;
    assert.ok(email.html.includes('dir="rtl"'));
    assert.equal(email.subject, "تمّت معالجة استرداد المبلغ");
    assert.ok(!email.text.includes("-"), "a refund isn't shown as a negative amount");
  });

  it("marks test purchases, and skips accounts without a verified address", async () => {
    const test = deps();
    await sendBillingEmail(test.d, event("INITIAL_PURCHASE", { store: "TEST_STORE", environment: "SANDBOX" }), "subscribed");
    assert.ok(test.sent[0].text.includes("Test purchase: nothing was charged."));
    assert.ok(!test.sent[0].text.includes("official receipt"));

    const none = deps({ accountEmail: async () => null });
    assert.equal(await sendBillingEmail(none.d, event("RENEWAL"), "renewed"), "no_verified_email");
    assert.equal(none.sent.length, 0);

    const anon = deps();
    assert.equal(
      await sendBillingEmail(anon.d, event("INITIAL_PURCHASE", { app_user_id: "$RCAnonymousID:x" }), "subscribed"),
      "no_account",
    );
  });

  it("doesn't retry an email Resend refuses, and can route to a test inbox", async () => {
    const { EmailError } = await import("@/server/email/resend");
    const refused = deps({
      mailer: {
        async send() {
          throw new EmailError("Resend 403 validation_error", 403);
        },
      },
    });
    assert.equal(await sendBillingEmail(refused.d, event("INITIAL_PURCHASE"), "subscribed"), "rejected_403");
    // Development: everything goes to the test inbox.
    const test = deps({ testRecipient: "me@resend-account.dev" });
    assert.equal(
      await sendBillingEmail(test.d, event("INITIAL_PURCHASE", { store: "TEST_STORE" }), "subscribed"),
      "sent_to_test_inbox",
    );
    await sendBillingEmail(test.d, event("RENEWAL"), "renewed");
    assert.deepEqual(test.sent.map((e) => e.to), ["me@resend-account.dev", "me@resend-account.dev"]);
  });

  it("tells when access ends after turning auto-renewal off", async () => {
    const { d, sent } = deps();
    await sendBillingEmail(d, event("CANCELLATION", { cancel_reason: "UNSUBSCRIBE" }), "cancelled");
    assert.ok(sent[0].text.includes("Access until: November 8, 2026"));
    assert.ok(!sent[0].text.includes("Amount"));
  });
});
