import { packOf, planOf } from "@/server/billing/config";
import {
  grantTopUp,
  syncCustomer,
  type BillingDeps,
} from "@/server/billing/service";
import type { NewBillingEvent } from "@/server/billing/store";

// RevenueCat → our backend (https://www.revenuecat.com/docs/integrations/webhooks).
// The route checks the authorization header (and the HMAC signature when
// a signing secret is set), records the event by its id and hands it to
// Inngest; processing runs there, so RevenueCat gets its 200 at once and a
// retried delivery is processed once. Subscription events don't trust the
// event's own fields: the customer is re-read from RevenueCat's API.
// Credit packs are granted from the event (verified, once per transaction).

const encoder = new TextEncoder();

/** Constant-time comparison of two strings. */
function same(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  }
  return diff === 0;
}

/**
 * The dashboard's "Authorization header value" is sent as is; accepted
 * with or without a "Bearer " prefix on either side.
 */
export function authorized(header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const strip = (v: string) => v.trim().replace(/^Bearer\s+/i, "");
  return same(strip(header), strip(secret));
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** `X-RevenueCat-Webhook-Signature: t=<unix s>,v1=<hex>` over `<t>.<raw body>`. */
export async function validSignature(
  header: string | null,
  rawBody: string,
  secret: string,
  now: Date,
  toleranceS = 300,
): Promise<boolean> {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((part) => {
      const [k, ...v] = part.trim().split("=");
      return [k, v.join("=")];
    }),
  );
  const t = Number(parts.t);
  if (!Number.isFinite(t) || !parts.v1) return false;
  if (Math.abs(now.getTime() / 1000 - t) > toleranceS) return false;
  return same(await hmacHex(secret, `${parts.t}.${rawBody}`), parts.v1.toLowerCase());
}

export type RcEvent = {
  id: string;
  type: string;
  appUserId: string | null;
  originalAppUserId: string | null;
  aliases: string[];
  productId: string | null;
  transactionId: string | null;
  environment: string | null;
  store: string | null;
  cancelReason: string | null;
  purchasedAt: string | null;
  /** End of the paid period (subscriptions), or of access after a cancel. */
  expirationAt: string | null;
  /** BILLING_ISSUE: until when the store keeps access. */
  graceUntil: string | null;
  eventAt: string | null;
  /** What the person paid, in their currency (negative for a refund). */
  price: number | null;
  currency: string | null;
  transferredFrom: string[];
  transferredTo: string[];
};

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const ms = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? new Date(v).toISOString() : null;
const strings = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/** The event inside a webhook body, or null if it isn't one. */
export function parseEvent(body: unknown): RcEvent | null {
  const event = (body as { event?: unknown } | null)?.event;
  if (typeof event !== "object" || event === null) return null;
  const e = event as Record<string, unknown>;
  const id = str(e.id);
  const type = str(e.type);
  if (!id || !type) return null;
  return {
    id,
    type,
    appUserId: str(e.app_user_id),
    originalAppUserId: str(e.original_app_user_id),
    aliases: strings(e.aliases),
    productId: str(e.product_id),
    transactionId: str(e.transaction_id),
    environment: str(e.environment),
    store: str(e.store),
    cancelReason: str(e.cancel_reason),
    purchasedAt: ms(e.purchased_at_ms),
    expirationAt: ms(e.expiration_at_ms),
    graceUntil: ms(e.grace_period_expiration_at_ms),
    eventAt: ms(e.event_timestamp_ms),
    price:
      typeof e.price_in_purchased_currency === "number" &&
      Number.isFinite(e.price_in_purchased_currency)
        ? e.price_in_purchased_currency
        : null,
    currency: str(e.currency),
    transferredFrom: strings(e.transferred_from),
    transferredTo: strings(e.transferred_to),
  };
}

const CLERK_ID = /^user_[A-Za-z0-9]+$/;

/**
 * The account an event belongs to: the RevenueCat App User ID is the Clerk
 * user id (the app logs in with it). Anonymous RevenueCat ids are ignored.
 */
export function accountOf(event: RcEvent): string | null {
  return (
    [event.appUserId, event.originalAppUserId, ...event.aliases].find(
      (id): id is string => !!id && CLERK_ID.test(id),
    ) ?? null
  );
}

/**
 * What's stored about a delivery: identifiers, timings, and what was paid
 * (for the receipt email). Never subscriber attributes.
 */
export function recordOf(event: RcEvent): NewBillingEvent {
  return {
    id: event.id,
    userId: accountOf(event),
    type: event.type,
    productId: event.productId,
    transactionId: event.transactionId,
    environment: event.environment,
    eventAt: event.eventAt,
    payload: {
      appUserId: event.appUserId,
      originalAppUserId: event.originalAppUserId,
      aliases: event.aliases,
      store: event.store,
      cancelReason: event.cancelReason,
      purchasedAt: event.purchasedAt,
      expirationAt: event.expirationAt,
      graceUntil: event.graceUntil,
      price: event.price,
      currency: event.currency,
      transferredFrom: event.transferredFrom,
      transferredTo: event.transferredTo,
    },
  };
}

/** The verified event again, from its stored record (in the Inngest job). */
export function eventFromRecord(row: {
  id: string;
  type: string;
  productId: string | null;
  transactionId: string | null;
  environment: string | null;
  eventAt: Date | null;
  payload: Record<string, unknown>;
}): RcEvent | null {
  const p = row.payload;
  const at = (v: unknown) => (typeof v === "string" ? Date.parse(v) : null);
  return parseEvent({
    event: {
      id: row.id,
      type: row.type,
      app_user_id: p.appUserId,
      original_app_user_id: p.originalAppUserId,
      aliases: p.aliases,
      product_id: row.productId,
      transaction_id: row.transactionId,
      environment: row.environment,
      store: p.store,
      cancel_reason: p.cancelReason,
      purchased_at_ms: at(p.purchasedAt),
      expiration_at_ms: at(p.expirationAt),
      grace_period_expiration_at_ms: at(p.graceUntil),
      price_in_purchased_currency: p.price,
      currency: p.currency,
      event_timestamp_ms: row.eventAt?.getTime() ?? null,
      transferred_from: p.transferredFrom,
      transferred_to: p.transferredTo,
    },
  });
}

export type ProcessOutcome =
  | { status: "processed"; outcome: string }
  | { status: "ignored"; outcome: string };

/**
 * Applies one verified event. Safe to run again for the same event: every
 * grant and revocation is keyed by the store transaction, and a sync only
 * re-reads RevenueCat.
 */
export async function processEvent(deps: BillingDeps, event: RcEvent): Promise<ProcessOutcome> {
  if (event.type === "TEST") return { status: "ignored", outcome: "test" };

  if (event.type === "TRANSFER") {
    const accounts = [...event.transferredFrom, ...event.transferredTo].filter((id) =>
      CLERK_ID.test(id),
    );
    for (const userId of new Set(accounts)) await syncCustomer(deps, userId);
    return { status: "processed", outcome: `synced:${accounts.length}` };
  }

  const userId = accountOf(event);
  if (!userId) return { status: "ignored", outcome: "anonymous" };
  const pack = packOf(event.productId);

  if (pack && event.type === "NON_RENEWING_PURCHASE") {
    if (!event.transactionId) return { status: "ignored", outcome: "no_transaction" };
    const result = await grantTopUp(
      deps,
      userId,
      pack.productId,
      event.transactionId,
      event.purchasedAt,
    );
    return { status: "processed", outcome: `top_up:${result}` };
  }

  // A pack refunded or reversed by the store: what's left of it is removed.
  // Credits already spent aren't taken back (docs/monetization.md).
  if (pack && event.type === "CANCELLATION") {
    if (!event.transactionId) return { status: "ignored", outcome: "no_transaction" };
    const grantId = `topup:${event.transactionId}`;
    const now = deps.now();
    if (!(await deps.store.grantExists(grantId))) {
      // The refund came before the purchase event: an empty grant takes its
      // place, so the late purchase event can't add the credits.
      await deps.store.grant({
        id: grantId,
        userId,
        source: "top_up",
        amount: 0,
        startsAt: event.purchasedAt ?? now.toISOString(),
        expiresAt: null,
        periodKey: null,
        productId: pack.productId,
        transactionId: event.transactionId,
        at: now,
      });
    }
    const removed = await deps.store.revoke(grantId, "refunded", now);
    return { status: "processed", outcome: `top_up_refund:${removed}` };
  }

  if (pack) return { status: "ignored", outcome: `top_up_${event.type.toLowerCase()}` };

  // Subscription lifecycle (purchase, renewal, cancellation, expiration,
  // billing issue, plan change…): the customer's record is the truth.
  if (event.productId && !planOf(event.productId)) {
    return { status: "ignored", outcome: "unknown_product" };
  }
  const result = await syncCustomer(deps, userId);
  return { status: "processed", outcome: `synced:${result.plan ?? "none"}:${result.active}` };
}
