import Constants from "expo-constants";
import { Linking, Platform } from "react-native";

// Settings → Help → "Rate Chameleon AI": the app's own page in the store,
// opened on writing a review. Only once the app is in that store (the URL
// is set in app.config.ts from APP_STORE_ID / PLAY_STORE_LISTED); before
// that the row isn't shown, since the page wouldn't exist.

/** The store page for this platform, or null while the app isn't listed. */
export function storePage(): string | null {
  const config = Constants.expoConfig;
  const url =
    Platform.OS === "ios" ? config?.ios?.appStoreUrl : config?.android?.playStoreUrl;
  return typeof url === "string" && url.startsWith("https://") ? url : null;
}

/** Opens the review page; false if nothing could open it. */
export async function openStoreReview(): Promise<boolean> {
  const page = storePage();
  if (!page) return false;
  // iOS: straight to "Write a review". Android: the Play Store app, else the web page.
  const candidates =
    Platform.OS === "ios"
      ? [`${page}?action=write-review`]
      : [
          page.replace(
            "https://play.google.com/store/apps/details",
            "market://details",
          ),
          page,
        ];
  for (const url of candidates) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // Try the next one.
    }
  }
  return false;
}
