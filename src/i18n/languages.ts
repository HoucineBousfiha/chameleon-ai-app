import type { Script } from "@/theme/typography";

export type AppLanguage = "en" | "fr" | "ar" | "ary";

type LanguageInfo = {
  /** The language's own name. Never translated, so people can always find theirs. */
  endonym: string;
  script: Script;
  rtl: boolean;
  /** BCP 47 tag for Intl formatting. Darija formats like Moroccan Arabic. */
  locale: string;
  /** ImageKit path of the flag shown in the language picker. */
  flag: string;
};

export const LANGUAGES: Record<AppLanguage, LanguageInfo> = {
  en: {
    endonym: "English",
    script: "latin",
    rtl: false,
    locale: "en",
    flag: "/app-assets/flags/gb.svg",
  },
  fr: {
    endonym: "Français",
    script: "latin",
    rtl: false,
    locale: "fr-MA",
    flag: "/app-assets/flags/fr.svg",
  },
  ar: {
    endonym: "العربية",
    script: "arabic",
    rtl: true,
    locale: "ar-MA",
    flag: "/app-assets/flags/sa.svg",
  },
  ary: {
    endonym: "الدارجة",
    script: "arabic",
    rtl: true,
    locale: "ar-MA",
    flag: "/app-assets/flags/ma.svg",
  },
};

export const LANGUAGE_ORDER: readonly AppLanguage[] = ["en", "fr", "ar", "ary"];

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === "string" && value in LANGUAGES;
}
