import { useAuth } from "@clerk/expo";
import { useEffect } from "react";

import { useLanguage } from "@/i18n";
import { resetBilling, syncBilling } from "@/lib/billing/api";
import {
  onPurchasesChanged,
  setPurchasesLanguage,
  syncPurchasesIdentity,
} from "@/lib/billing/purchases";
import { useGetToken } from "@/lib/auth/use-get-token";

/**
 * Keeps RevenueCat on the Clerk account (log in / switch / log out) and in
 * the app's language, and tells the server when the device sees a purchase
 * change (a renewal, a pending purchase that went through). Renders nothing.
 */
export function BillingSetup() {
  const { isLoaded, userId } = useAuth();
  const getToken = useGetToken();
  const { language } = useLanguage();
  const account = isLoaded ? (userId ?? null) : undefined;

  useEffect(() => {
    if (account === undefined) return;
    resetBilling(account);
    void syncPurchasesIdentity(account).then(() => setPurchasesLanguage(language));
  }, [account, language]);

  useEffect(() => {
    if (!account) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const remove = onPurchasesChanged(() => {
      // Several updates arrive together: one sync.
      clearTimeout(timer);
      timer = setTimeout(() => void syncBilling(getToken), 1500);
    });
    return () => {
      clearTimeout(timer);
      remove();
    };
  }, [account, getToken]);

  return null;
}
