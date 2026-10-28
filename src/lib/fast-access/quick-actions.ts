// App icon quick actions (long-press the icon): Record video, Take photo, and
// Call the first number of the emergency strip. Titles follow the app
// language; the number follows the region and the person's own list.

import * as QuickActions from "expo-quick-actions";
import type { Href } from "expo-router";
import { router } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

import { i18n } from "@/i18n";
import { entryTitle } from "@/lib/emergency-presentation";
import { track } from "@/lib/events/track";
import { FIRST_ENTRY_ID, type FastAccessAction } from "@/lib/fast-access/links";
import type { EmergencyInfo } from "@/lib/region/detect";
import { Sentry } from "@/lib/sentry";

type Params = { action: FastAccessAction; href: string };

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
      params: { action: "record-video", href: "/record?mode=video" },
    },
    {
      id: "record-photo",
      title: t("fastAccess.takePhoto"),
      icon: icon("record-photo"),
      params: { action: "record-photo", href: "/record?mode=photo" },
    },
  ];
  if (first) {
    items.push({
      id: "call",
      title: t("fastAccess.call", { number: first.number }),
      subtitle: entryTitle(t, first),
      icon: icon("call"),
      params: { action: "call", href: `/call?id=${FIRST_ENTRY_ID}` },
    });
  }
  QuickActions.setItems(items).catch((error) =>
    Sentry.captureException(error, { tags: { feature: "quick-actions" } }),
  );
}

function isOurs(params: unknown): params is Params {
  const p = params as Partial<Params> | null | undefined;
  return typeof p?.href === "string" && typeof p.action === "string";
}

// The action that launched the app is handled once, whichever navigator
// (onboarding or the tabs) mounts first.
let initialHandled = false;

function open(action: QuickActions.Action) {
  if (!isOurs(action.params)) return;
  const { href, action: name } = action.params;
  track("app/fast-access.opened", { source: "quick-action", action: name });
  // After the current render: the navigator must be mounted.
  setTimeout(() => router.navigate(href as Href));
}

/**
 * Opens what the person picked on the app icon. Used in the group layouts
 * (not the root one): navigating needs a mounted navigator.
 */
export function useQuickActionRouting() {
  useEffect(() => {
    if (!initialHandled) {
      initialHandled = true;
      if (QuickActions.initial) open(QuickActions.initial);
    }
    const sub = QuickActions.addListener(open);
    return () => sub.remove();
  }, []);
}
