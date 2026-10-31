// RevenueCat's REST API (v1), server only: the authoritative record of a
// customer's purchases, read with the secret key. The app's own purchase
// callbacks are never trusted for access or credits; after a purchase or a
// webhook, the server asks RevenueCat directly.

export type RcEntitlement = {
  productId: string;
  purchaseDate: string | null;
  expiresDate: string | null;
  gracePeriodExpiresDate: string | null;
};

export type RcSubscription = {
  productId: string;
  purchaseDate: string | null;
  originalPurchaseDate: string | null;
  expiresDate: string | null;
  periodType: string | null;
  store: string | null;
  unsubscribeDetectedAt: string | null;
  billingIssuesDetectedAt: string | null;
  gracePeriodExpiresDate: string | null;
  refundedAt: string | null;
  isSandbox: boolean;
};

export type RcNonSubscription = {
  productId: string;
  id: string;
  purchaseDate: string | null;
  store: string | null;
  isSandbox: boolean;
  /** The store's transaction id (the same as in webhooks), when given. */
  storeTransactionId: string | null;
};

export type SubscriberSnapshot = {
  entitlements: Record<string, RcEntitlement>;
  subscriptions: RcSubscription[];
  nonSubscriptions: RcNonSubscription[];
  managementUrl: string | null;
};

export interface RevenueCatApi {
  subscriber(appUserId: string): Promise<SubscriberSnapshot>;
}

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const iso = (v: unknown) => {
  const s = str(v);
  return s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : null;
};
const obj = (v: unknown) =>
  (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;

/** Reads GET /v1/subscribers/{id}; unknown or malformed parts are dropped. */
export function parseSubscriber(body: unknown): SubscriberSnapshot {
  const subscriber = obj(obj(body).subscriber);
  const entitlements: Record<string, RcEntitlement> = {};
  for (const [id, raw] of Object.entries(obj(subscriber.entitlements))) {
    const e = obj(raw);
    const productId = str(e.product_identifier);
    if (!productId) continue;
    entitlements[id] = {
      productId,
      purchaseDate: iso(e.purchase_date),
      expiresDate: iso(e.expires_date),
      gracePeriodExpiresDate: iso(e.grace_period_expires_date),
    };
  }
  const subscriptions = Object.entries(obj(subscriber.subscriptions)).map(
    ([productId, raw]): RcSubscription => {
      const s = obj(raw);
      return {
        productId,
        purchaseDate: iso(s.purchase_date),
        originalPurchaseDate: iso(s.original_purchase_date),
        expiresDate: iso(s.expires_date),
        periodType: str(s.period_type),
        store: str(s.store),
        unsubscribeDetectedAt: iso(s.unsubscribe_detected_at),
        billingIssuesDetectedAt: iso(s.billing_issues_detected_at),
        gracePeriodExpiresDate: iso(s.grace_period_expires_date),
        refundedAt: iso(s.refunded_at),
        isSandbox: s.is_sandbox === true,
      };
    },
  );
  const nonSubscriptions: RcNonSubscription[] = [];
  for (const [productId, list] of Object.entries(obj(subscriber.non_subscriptions))) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const p = obj(raw);
      const id = str(p.id);
      if (!id) continue;
      nonSubscriptions.push({
        productId,
        id,
        purchaseDate: iso(p.purchase_date),
        store: str(p.store),
        isSandbox: p.is_sandbox === true,
        storeTransactionId: str(p.store_transaction_id),
      });
    }
  }
  return {
    entitlements,
    subscriptions,
    nonSubscriptions,
    managementUrl: str(subscriber.management_url),
  };
}

export class RevenueCatUnavailable extends Error {}

/** The real API. REVENUECAT_SECRET_API_KEY never leaves the server. */
export function revenueCatApi(): RevenueCatApi {
  return {
    async subscriber(appUserId) {
      const key = process.env.REVENUECAT_SECRET_API_KEY?.trim();
      if (!key) {
        throw new Error(
          "Missing server environment variable REVENUECAT_SECRET_API_KEY (see .env.example)",
        );
      }
      const response = await fetch(
        `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
        {
          headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) {
        throw new RevenueCatUnavailable(`RevenueCat subscriber lookup failed (${response.status})`);
      }
      return parseSubscriber(await response.json());
    },
  };
}
