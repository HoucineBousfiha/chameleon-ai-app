import type { SymbolViewProps } from "expo-symbols";

import type { PlanFeature, Worry } from "@/lib/onboarding/model";

// Icons for the journey's answers, the scenes they lead to and the app's features.

type Icon = SymbolViewProps["name"];

export const WORRY_ICONS: Record<Worry, Icon> = {
  accident: { ios: "car.fill", android: "directions_car" },
  theft: { ios: "bag.fill", android: "shopping_bag" },
  scam: { ios: "creditcard.fill", android: "credit_card" },
  harassment: { ios: "person.fill.questionmark", android: "person_alert" },
  dispute: { ios: "person.2.fill", android: "group" },
  property_damage: { ios: "house.fill", android: "home" },
};

/** The practice viewfinder's second, smaller icon: what went wrong. */
export const WORRY_DETAIL_ICONS: Record<Worry, Icon> = {
  accident: { ios: "burst.fill", android: "flare" },
  theft: { ios: "exclamationmark.triangle.fill", android: "warning" },
  scam: { ios: "exclamationmark.bubble.fill", android: "sms_failed" },
  harassment: { ios: "bubble.left.fill", android: "chat_bubble" },
  dispute: { ios: "bolt.fill", android: "bolt" },
  property_damage: { ios: "hammer.fill", android: "construction" },
};

export const FEATURE_ICONS: Record<PlanFeature, Icon> = {
  record: { ios: "camera.fill", android: "photo_camera" },
  seal: { ios: "touchid", android: "fingerprint" },
  report: { ios: "sparkles", android: "auto_awesome" },
  plan: { ios: "building.columns.fill", android: "account_balance" },
  documents: { ios: "doc.text.fill", android: "description" },
  nearby: { ios: "mappin.and.ellipse", android: "location_on" },
  emergency: { ios: "phone.fill", android: "call" },
  fast_access: { ios: "bolt.fill", android: "bolt" },
};
