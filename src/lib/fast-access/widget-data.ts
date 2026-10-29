// What the widgets, iOS controls and Android tiles show. They can't run the
// app's JavaScript or read its storage, so the app hands them a small JSON
// document, in the app's language (Darija included), whenever the language
// or the numbers change. The native readers (targets/widgets/SharedData.swift,
// modules/fast-access/android/.../FastAccessData.kt) parse this exact shape:
// bump `v` on any breaking change.

import { setFastAccessData } from "../../../modules/fast-access";

import { i18n } from "@/i18n";
import { LANGUAGES, isAppLanguage } from "@/i18n/languages";
import type { EmergencyLabel } from "@/lib/emergency";
import { entryIcon, entryTitle } from "@/lib/emergency-presentation";
import { flagOf } from "@/lib/region/country-names";
import type { EmergencyInfo } from "@/lib/region/detect";
import { Sentry } from "@/lib/sentry";

export type WidgetData = {
  v: 1;
  rtl: boolean;
  labels: {
    record: string;
    recordVideo: string;
    takePhoto: string;
    emergency: string;
    /** One word, for the Lock Screen and tiles. */
    emergencyShort: string;
    /** "Call 19": the first number of the strip. */
    callFirst: string;
  };
  /** Emoji flag of the country the numbers are for, or "" if unknown. */
  flag: string;
  /** Where the numbers apply (for the call event), or null if unknown. */
  country: string | null;
  /** The strip: the person's first four numbers for the region. */
  entries: {
    id: string;
    title: string;
    number: string;
    /** The service, or "contact": logged with a call made from a widget. */
    service: EmergencyLabel | "contact";
    /** SF Symbol name (iOS). */
    symbol: string;
  }[];
};

export function buildWidgetData(info: EmergencyInfo): WidgetData {
  const t = i18n.t.bind(i18n);
  const language = isAppLanguage(i18n.language) ? i18n.language : "en";
  const first = info.strip[0];
  return {
    v: 1,
    rtl: LANGUAGES[language].rtl,
    labels: {
      record: t("fastAccess.record"),
      recordVideo: t("fastAccess.recordVideo"),
      takePhoto: t("fastAccess.takePhoto"),
      emergency: t("emergency.title"),
      emergencyShort: t("fastAccess.emergency"),
      callFirst: first ? t("fastAccess.call", { number: first.number }) : "",
    },
    flag: info.country ? flagOf(info.country) : "",
    country: info.country,
    entries: info.strip.map((entry) => {
      const icon = entryIcon(entry);
      return {
        id: entry.id,
        title: entryTitle(t, entry),
        number: entry.number,
        service: entry.kind === "service" ? entry.label : "contact",
        symbol: typeof icon === "string" ? icon : (icon.ios ?? "phone.fill"),
      };
    }),
  };
}

let last: string | null = null;

export function setWidgetData(info: EmergencyInfo) {
  const json = JSON.stringify(buildWidgetData(info));
  // Every refresh costs widget reloads (limited per day on iOS).
  if (json === last) return;
  try {
    setFastAccessData(json);
    last = json;
  } catch (error) {
    Sentry.captureException(error, { tags: { feature: "widgets" } });
  }
}
