import { getCalendars, getLocales } from "expo-localization";
import { createInstance } from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import { I18nManager, Platform } from "react-native";

import { isAppLanguage, LANGUAGES, type AppLanguage } from "@/i18n/languages";
import { ar } from "@/i18n/locales/ar";
import { ary } from "@/i18n/locales/ary";
import { en } from "@/i18n/locales/en";
import { fr } from "@/i18n/locales/fr";
import { getSavedLanguage, saveLanguage } from "@/lib/launch/launch-flow";
import { normalizeCountry, resolveRegion } from "@/lib/region/resolve";

declare module "i18next" {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}

/**
 * Best guess before the user picks: French → French, Arabic in Morocco →
 * Darija, other Arabic → MSA, anything else → English. "In Morocco" is the
 * device's own guess of the country (time zone first), as for the pickers.
 */
export function deviceLanguage(): AppLanguage {
  const [locale] = getLocales();
  if (locale?.languageCode === "fr") return "fr";
  if (locale?.languageCode !== "ar") return "en";
  const region = resolveRegion({
    gps: null,
    timeZone: getCalendars()[0]?.timeZone ?? null,
    locale: normalizeCountry(locale.regionCode),
  });
  return region?.country === "MA" ? "ary" : "ar";
}

/**
 * The layout direction is applied live through the root `direction` style and
 * Expo Router's LocaleProvider. forceRTL makes the native side match from the
 * next cold start on, without a reload now.
 */
function syncNativeDirection(language: AppLanguage) {
  if (Platform.OS === "web") return;
  const rtl = LANGUAGES[language].rtl;
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== rtl) I18nManager.forceRTL(rtl);
}

const saved = getSavedLanguage();
if (saved) syncNativeDirection(saved);

const i18n = createInstance();
i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fr: { translation: fr },
    ar: { translation: ar },
    ary: { translation: ary },
  },
  lng: saved ?? deviceLanguage(),
  fallbackLng: "en",
  // Resources are bundled, so initialise synchronously: no frame without text.
  initAsync: false,
  interpolation: { escapeValue: false },
});

/** Switches the UI language for this session only (the picker's live preview). */
export function previewLanguage(language: AppLanguage) {
  if (i18n.language !== language) i18n.changeLanguage(language);
}

/** Saves the user's choice and lines the native layout direction up with it. */
export function confirmLanguage(language: AppLanguage) {
  previewLanguage(language);
  saveLanguage(language);
  syncNativeDirection(language);
}

/**
 * For a switch between left-to-right and right-to-left: saves the choice and
 * the native direction without changing the screen now. The app reloads
 * right after, so everything (native tab bar and navigation included) starts
 * in the new direction at once instead of flipping half-way.
 */
export function confirmLanguageForReload(language: AppLanguage) {
  saveLanguage(language);
  syncNativeDirection(language);
}

export function useLanguage() {
  const { i18n: instance } = useTranslation();
  const language: AppLanguage = isAppLanguage(instance.language)
    ? instance.language
    : "en";
  const info = LANGUAGES[language];
  return {
    language,
    ...info,
    direction: info.rtl ? ("rtl" as const) : ("ltr" as const),
  };
}

export { i18n };
