import { getLocales } from "expo-localization";
import type { PurchasesStoreProduct } from "react-native-purchases";

import { apiFetch } from "@/lib/api";
import { currencyForCountry } from "@/lib/billing/country-currency";
import { estimateInCurrency, type ExchangeRate } from "@/lib/billing/model";
import { currentEmergencyInfo } from "@/lib/region/detect";

// The store charges in the currency of the person's store account, which
// can differ from their own: the App Store bills Morocco in USD. The price
// shown stays the store's; this adds an estimate next to it, in the currency
// of the app's country: the one picked in Settings, else the detected one
// (docs/monetization.md).

/** A paywall never waits longer than this for an estimate. */
const WAIT_MS = 2_500;

const rates = new Map<string, number>();

function localCurrency(): string | null {
  return (
    currencyForCountry(currentEmergencyInfo().country) ??
    getLocales()[0]?.currencyCode?.toUpperCase() ??
    null
  );
}

async function fetchRate(from: string, to: string) {
  try {
    const response = await apiFetch(`/api/billing/exchange-rate?from=${from}&to=${to}`);
    if (!response.ok) return;
    const { rate } = (await response.json()) as ExchangeRate;
    rates.set(`${from}:${to}`, rate);
  } catch {
    // No estimate: the store's price is all that's needed.
  }
}

/** Call before showing prices, so the estimate is there with them. Never throws. */
export async function prepareLocalPrice(from: string | undefined): Promise<void> {
  const to = localCurrency();
  if (!from || !to || from === to || rates.has(`${from}:${to}`)) return;
  await Promise.race([
    fetchRate(from, to),
    new Promise((resolve) => setTimeout(resolve, WAIT_MS)),
  ]);
}

/** The price in the local currency, or null when there's nothing to add. */
export function localPriceEstimate(
  product: Pick<PurchasesStoreProduct, "price" | "currencyCode">,
  locale: string,
): string | null {
  const to = localCurrency();
  if (!to || to === product.currencyCode) return null;
  const rate = rates.get(`${product.currencyCode}:${to}`);
  return rate ? estimateInCurrency(product.price, rate, to, locale) : null;
}
