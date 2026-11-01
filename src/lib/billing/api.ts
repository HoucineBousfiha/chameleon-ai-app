import { useCallback, useEffect, useState } from "react";

import { i18n } from "@/i18n";
import { apiFetch } from "@/lib/api";
import type { BillingCatalog, BillingStatus } from "@/lib/billing/model";

// The signed-in person's plan and credits, from the server's ledger
// (GET /api/billing). One copy in memory, shared by every screen, so the
// Analyze button, the paywall and Settings agree; refreshed when a screen
// asks and after any purchase. The app never computes a balance itself.

type GetToken = () => Promise<string | null>;

export type BillingState =
  | { kind: "loading" }
  | { kind: "loaded"; status: BillingStatus }
  | { kind: "signed-out" }
  | { kind: "unavailable" };

let current: BillingState = { kind: "loading" };
let owner: string | null = null;
const listeners = new Set<() => void>();

function set(next: BillingState) {
  current = next;
  listeners.forEach((l) => l());
}

async function call(
  getToken: GetToken,
  path: string,
  method: "GET" | "POST",
): Promise<BillingState> {
  const token = await getToken();
  if (!token) return { kind: "signed-out" };
  try {
    const response = await apiFetch(path, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401) return { kind: "signed-out" };
    if (!response.ok) return { kind: "unavailable" };
    return { kind: "loaded", status: (await response.json()) as BillingStatus };
  } catch {
    return { kind: "unavailable" };
  }
}

let catalog: BillingCatalog | null = null;

/** Plans and prices of AI features, before there's an account. Null if unreachable. */
export async function fetchBillingCatalog(): Promise<BillingCatalog | null> {
  if (catalog) return catalog;
  try {
    const response = await apiFetch("/api/billing/catalog");
    if (!response.ok) return null;
    catalog = (await response.json()) as BillingCatalog;
    return catalog;
  } catch {
    return null;
  }
}

/** The status already in memory (no request), or null. Works offline. */
export function cachedBilling(): BillingStatus | null {
  return current.kind === "loaded" ? current.status : null;
}

let inflight: Promise<BillingStatus | null> | null = null;
/** The last token getter a screen used, to reload after an account switch. */
let lastGetToken: GetToken | null = null;

/**
 * Reads the status again (shared: screens asking at once share one
 * request). Returns it, or null if it couldn't.
 */
export function refreshBilling(getToken: GetToken): Promise<BillingStatus | null> {
  lastGetToken = getToken;
  inflight ??= (async () => {
    const forAccount = owner;
    try {
      // With the app's language: billing emails are sent in it.
      const next = await call(getToken, `/api/billing?lang=${i18n.language}`, "GET");
      // Signed out or switched meanwhile: this answer is someone else's.
      if (forAccount !== owner) return null;
      // A failed refresh keeps what's on screen.
      if (next.kind === "loaded" || current.kind !== "loaded") set(next);
      return next.kind === "loaded" ? next.status : null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/**
 * After a purchase or restore: the server re-reads RevenueCat and updates
 * the plan and credits. Returns the new status, or null.
 */
export async function syncBilling(getToken: GetToken): Promise<BillingStatus | null> {
  const forAccount = owner;
  const next = await call(getToken, "/api/billing/sync", "POST");
  if (forAccount !== owner) return null;
  if (next.kind === "loaded") set(next);
  return next.kind === "loaded" ? next.status : null;
}

/** Forgets the previous account's status (sign-out, account switch). */
export function resetBilling(userId: string | null) {
  if (owner === userId) return;
  owner = userId;
  // A request for the previous account no longer counts.
  inflight = null;
  set(userId ? { kind: "loading" } : { kind: "signed-out" });
  // Screens already showing it load the new account's.
  if (userId && lastGetToken && listeners.size > 0) void refreshBilling(lastGetToken);
}

/**
 * The status, loaded on first use and shared. `getToken` must keep its
 * identity across renders (useGetToken).
 */
export function useBilling(getToken: GetToken, signedIn: boolean) {
  const [state, setState] = useState<BillingState>(current);

  useEffect(() => {
    const listener = () => setState(current);
    listeners.add(listener);
    listener();
    return () => {
      listeners.delete(listener);
    };
  }, []);

  // Loaded on first use, and again after an account switch reset it.
  const needsLoad = state.kind === "loading";
  useEffect(() => {
    if (signedIn && needsLoad) void refreshBilling(getToken);
  }, [getToken, needsLoad, signedIn]);

  const refresh = useCallback(() => refreshBilling(getToken), [getToken]);
  return { state: signedIn ? state : ({ kind: "signed-out" } as const), refresh };
}
