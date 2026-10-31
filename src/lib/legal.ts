// The public website's pages the app links to (website/: Terms of Use,
// Privacy Policy, Disclaimer, Contact), in the app's language: English at
// the root, French under /fr/, Arabic under /ar/ (Darija reads the Arabic
// pages; the site has no Darija version). The site is set in .env
// (EXPO_PUBLIC_WEBSITE_URL). Without it, the older EXPO_PUBLIC_TERMS_URL /
// EXPO_PUBLIC_PRIVACY_URL still give those two pages. Only https URLs count:
// a page without one isn't linked at all, never a link that goes nowhere.

import type { AppLanguage } from "@/i18n/languages";

export type WebsitePage = "terms" | "privacy" | "disclaimer" | "contact";

function httpsUrl(value: string | undefined): string | null {
  const url = value?.trim();
  return url && /^https:\/\/\S+$/.test(url) ? url : null;
}

const SITE_PREFIX: Record<AppLanguage, string> = {
  en: "",
  fr: "fr/",
  ar: "ar/",
  ary: "ar/",
};

/** One page of the website in the app's language, or null without a site. */
export function websitePage(
  page: WebsitePage,
  language: AppLanguage,
): string | null {
  const site = httpsUrl(process.env.EXPO_PUBLIC_WEBSITE_URL)?.replace(/\/+$/, "");
  return site ? `${site}/${SITE_PREFIX[language]}${page}/` : null;
}

export function legalUrls(language: AppLanguage) {
  return {
    terms:
      websitePage("terms", language) ??
      httpsUrl(process.env.EXPO_PUBLIC_TERMS_URL),
    privacy:
      websitePage("privacy", language) ??
      httpsUrl(process.env.EXPO_PUBLIC_PRIVACY_URL),
  };
}
