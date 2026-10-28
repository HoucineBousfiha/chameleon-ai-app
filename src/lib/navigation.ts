import { router } from "expo-router";

/**
 * Back, or Home when there's nothing behind this screen: a widget, control
 * or quick action can open the camera (then an incident) at launch, with no
 * Home underneath.
 */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}
