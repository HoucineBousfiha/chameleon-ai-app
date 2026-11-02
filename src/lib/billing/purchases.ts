import { Platform } from "react-native";
import Purchases, {
  LOG_LEVEL,
  PURCHASES_ERROR_CODE,
  type PurchasesError,
  type PurchasesOffering,
  type PurchasesPackage,
} from "react-native-purchases";

import type { AppLanguage } from "@/i18n/languages";
import { capturePaymentError } from "@/lib/sentry";

// RevenueCat in the app (PLAN.md Phase 11): the store purchase sheets, the
// paywall and the offerings, with prices in the person's currency. Only
// public SDK keys live here. The app never decides access or credits: after
// a purchase it asks the server to re-read RevenueCat (src/lib/billing/api.ts).
//
// Identity: the RevenueCat App User ID is the Clerk user id (never an
// email), so purchases follow the account on every device. Signed out, the
// SDK falls back to an anonymous id, and purchases are only offered while
// signed in.
//
// Keys: development builds use the Test Store key when it's set (fake
// purchases, no store account needed); release builds use the platform
// keys. A release build with a Test Store key would crash on purpose.

function apiKey(): string | null {
  const testStore = process.env.EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY?.trim();
  if (__DEV__ && testStore) return testStore;
  const key =
    Platform.OS === "ios"
      ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY
      : Platform.OS === "android"
        ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY
        : undefined;
  return key?.trim() || null;
}

let configured = false;
let identity: string | null = null;

/** Whether purchases can work in this build (a key for this platform). */
export function purchasesAvailable(): boolean {
  return apiKey() !== null;
}

/** The SDK reports a closed purchase sheet as an error: not one for us. */
const CANCELLED = /cancel/i;

/**
 * The SDK's own logs. By default it prints its errors with console.error,
 * which in development covers the screen with an error overlay, even for a
 * purchase the person simply cancelled. Cancellations are dropped; other
 * SDK errors become warnings (failures that matter reach Sentry through
 * capturePaymentError where they happen). Release builds log nothing.
 */
function logRevenueCat(level: LOG_LEVEL, message: string) {
  if (!__DEV__) return;
  if (level === LOG_LEVEL.ERROR || level === LOG_LEVEL.WARN) {
    if (CANCELLED.test(message)) return;
    console.warn(`[RevenueCat] ${message}`);
  }
}

function configure(userId: string | null): boolean {
  if (configured) return true;
  const key = apiKey();
  if (!key) return false;
  try {
    Purchases.setLogHandler(logRevenueCat);
    Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.WARN : LOG_LEVEL.ERROR);
    Purchases.configure({ apiKey: key, appUserID: userId });
    configured = true;
    identity = userId;
  } catch (error) {
    capturePaymentError(error, { operation: "configure" });
  }
  return configured;
}

/**
 * Keeps RevenueCat on the signed-in account: logs in with the Clerk id when
 * it appears or changes (switching accounts), logs out on sign-out. Never
 * creates a second customer for the same account: logIn with the same id
 * is a no-op.
 */
export async function syncPurchasesIdentity(userId: string | null): Promise<void> {
  if (!configured) {
    configure(userId);
    return;
  }
  if (identity === userId) return;
  try {
    if (userId) {
      await Purchases.logIn(userId);
    } else {
      await Purchases.logOut();
    }
    identity = userId;
  } catch (error) {
    // logOut on an anonymous customer throws; nothing to undo then.
    if (!userId) {
      identity = null;
      return;
    }
    capturePaymentError(error, { operation: "identify" });
  }
}

/** Paywall and store sheets in the app's language (Darija: Arabic). */
export async function setPurchasesLanguage(language: AppLanguage) {
  if (!configured) return;
  const locale = { en: "en", fr: "fr", ar: "ar", ary: "ar" }[language];
  await Purchases.overridePreferredLocale(locale).catch(() => {});
}

/** Ready to buy as this account: configured and logged in with its id. */
export async function readyFor(userId: string): Promise<boolean> {
  if (!configure(userId)) return false;
  await syncPurchasesIdentity(userId);
  return identity === userId;
}

/** Ready to show prices before there's an account (buying still needs one). */
export function readyToBrowse(): boolean {
  return configure(identity);
}

/** One offering by id, or null (never another one in its place). */
export async function getOffering(id: string): Promise<PurchasesOffering | null> {
  try {
    const offerings = await Purchases.getOfferings();
    return offerings.all[id] ?? null;
  } catch (error) {
    capturePaymentError(error, { operation: "fetch_offerings", offeringId: id });
    return null;
  }
}

export type PurchaseOutcome = "purchased" | "cancelled" | "pending" | "failed";

/** What a store error means for the person. */
export function purchaseErrorOutcome(error: unknown): PurchaseOutcome {
  const code = (error as Partial<PurchasesError> | null)?.code;
  if (code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return "cancelled";
  // Waiting for approval (Ask to Buy, a bank, a cash payment): the store
  // completes it later, and RevenueCat tells the server then.
  if (code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return "pending";
  return "failed";
}

/** Buys one package (a credit pack). The server grants what it pays for. */
export async function buyPackage(pkg: PurchasesPackage): Promise<PurchaseOutcome> {
  try {
    await Purchases.purchasePackage(pkg);
    return "purchased";
  } catch (error) {
    const outcome = purchaseErrorOutcome(error);
    if (outcome === "failed") {
      capturePaymentError(error, {
        operation: "purchase",
        productId: pkg.product.identifier,
        packageId: pkg.identifier,
        offeringId: pkg.presentedOfferingContext?.offeringIdentifier,
      });
    }
    return outcome;
  }
}

/** "Restore purchases": the store's purchases back on this account. */
export async function restore(): Promise<boolean> {
  try {
    await Purchases.restorePurchases();
    return true;
  } catch (error) {
    capturePaymentError(error, { operation: "restore" });
    return false;
  }
}

/** The store's own subscription page (cancel, change plan). */
export async function openStoreSubscriptions(managementUrl: string | null): Promise<boolean> {
  try {
    await Purchases.showManageSubscriptions();
    return true;
  } catch {
    if (!managementUrl) return false;
    const { openURL } = await import("expo-linking");
    await openURL(managementUrl);
    return true;
  }
}

/**
 * Calls `listener` when RevenueCat sees the account's purchases change on
 * this device (a renewal, a purchase finishing later). Returns a remover.
 */
export function onPurchasesChanged(listener: () => void): () => void {
  if (!configured) return () => {};
  const handler = () => listener();
  Purchases.addCustomerInfoUpdateListener(handler);
  return () => {
    Purchases.removeCustomerInfoUpdateListener(handler);
  };
}
