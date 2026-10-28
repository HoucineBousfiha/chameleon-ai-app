// App icon quick actions (long-press the icon): Record video, Take photo, and
// Call the first number of the emergency strip. Titles follow the app
// language; the number follows the region and the person's own list.
// src/lib/fast-access/launch.ts opens them, from `params.action`.

import * as QuickActions from "expo-quick-actions";
import { Platform } from "react-native";

import { i18n } from "@/i18n";
import { entryTitle } from "@/lib/emergency-presentation";
import type { FastAccessAction } from "@/lib/fast-access/links";
import type { EmergencyInfo } from "@/lib/region/detect";
import { Sentry } from "@/lib/sentry";

// iOS: SF Symbols. Android: vector drawables from modules/fast-access.
const ICONS: Record<FastAccessAction, { ios: string; android: string }> = {
  "record-video": {
    ios: "symbol:video.fill",
    android: "fast_access_shortcut_video",
  },
  "record-photo": {
    ios: "symbol:camera.fill",
    android: "fast_access_shortcut_photo",
  },
  call: { ios: "symbol:phone.fill", android: "fast_access_shortcut_call" },
};

const icon = (action: FastAccessAction) =>
  Platform.OS === "ios" ? ICONS[action].ios : ICONS[action].android;

export function setQuickActions(info: EmergencyInfo) {
  const t = i18n.t.bind(i18n);
  const first = info.strip[0];
  const items: QuickActions.Action[] = [
    {
      id: "record-video",
      title: t("fastAccess.recordVideo"),
      icon: icon("record-video"),
      params: { action: "record-video" },
    },
    {
      id: "record-photo",
      title: t("fastAccess.takePhoto"),
      icon: icon("record-photo"),
      params: { action: "record-photo" },
    },
  ];
  if (first) {
    items.push({
      id: "call",
      title: t("fastAccess.call", { number: first.number }),
      subtitle: entryTitle(t, first),
      icon: icon("call"),
      params: { action: "call" },
    });
  }
  QuickActions.setItems(items).catch((error) =>
    Sentry.captureException(error, { tags: { feature: "quick-actions" } }),
  );
}
