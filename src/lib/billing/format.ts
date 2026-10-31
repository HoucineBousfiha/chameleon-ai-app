import { useMemo } from "react";
import { Platform } from "react-native";
import { useTranslation } from "react-i18next";

import { useLanguage } from "@/i18n";

/**
 * Numbers and dates for billing screens, in the app's locale (AGENTS.md
 * rule 2), and the name of this device's store.
 */
export function useBillingFormat() {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  return useMemo(() => {
    const numbers = new Intl.NumberFormat(locale);
    const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    return {
      count: (n: number) => numbers.format(n),
      signed: (n: number) => (n > 0 ? `+${numbers.format(n)}` : numbers.format(n)),
      date: (iso: string) => dates.format(new Date(iso)),
      store: Platform.OS === "android" ? t("billing.store.android") : t("billing.store.ios"),
    };
  }, [locale, t]);
}
