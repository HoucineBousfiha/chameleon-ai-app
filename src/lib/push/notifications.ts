import Constants from "expo-constants";
import { requireOptionalNativeModule } from "expo";
import type * as ExpoNotifications from "expo-notifications";
import { router } from "expo-router";
import type { TFunction } from "i18next";
import { Alert, Linking, Platform } from "react-native";

import type { AppLanguage } from "@/i18n/languages";
import { apiFetch } from "@/lib/api";
import { isAllowedPushUrl, PUSH_CHANNELS } from "@/lib/push/model";
import { preferences } from "@/lib/storage";

// Push notifications on the device (expo-notifications; delivered by APNs
// on iOS and Firebase Cloud Messaging on Android through the Expo push
// service). expo-notifications is native: a build made before it was added
// has no such module, so it's loaded only when present and everything here
// is a no-op without it.
//
// Permission is asked at a moment it helps (after sending an analysis,
// with a short explanation first), never at launch. A tap opens the screen
// the notification is about, if it's one the app knows.

type Notifications = typeof ExpoNotifications;
let module_: Notifications | null | undefined;

function load(): Notifications | null {
  if (module_ !== undefined) return module_;
  module_ = requireOptionalNativeModule("ExpoPushTokenManager")
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require("expo-notifications") as Notifications)
    : null;
  return module_;
}

export const pushAvailable = () => load() !== null;

const TOKEN_KEY = "push.token";
const ASKED_KEY = "push.promptShown";

/** The token this device last registered (sent with security-sensitive calls). */
export const currentPushToken = () => preferences.get(TOKEN_KEY);

export type PushPermission =
  | "granted"
  | "undetermined"
  | "denied"
  /** Denied and the system won't ask again: only Settings can change it. */
  | "blocked"
  | "unavailable";

export async function pushPermission(): Promise<PushPermission> {
  const N = load();
  if (!N) return "unavailable";
  const p = await N.getPermissionsAsync();
  if (Platform.OS === "ios") {
    const s = p.ios?.status;
    if (
      s === N.IosAuthorizationStatus.AUTHORIZED ||
      s === N.IosAuthorizationStatus.PROVISIONAL ||
      s === N.IosAuthorizationStatus.EPHEMERAL
    ) {
      return "granted";
    }
    if (s === N.IosAuthorizationStatus.NOT_DETERMINED) return "undetermined";
    return "blocked";
  }
  if (p.granted) return "granted";
  return p.canAskAgain ? (p.status === "undetermined" ? "undetermined" : "denied") : "blocked";
}

/**
 * Notification behaviour and Android channels, once at launch. Channels
 * must exist before the permission prompt on Android 13+.
 */
export async function configureNotifications(t: TFunction) {
  const N = load();
  if (!N) return;
  N.setNotificationHandler({
    // Shown while the app is open too: the person may be on another screen.
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android") {
    for (const channel of PUSH_CHANNELS) {
      await N.setNotificationChannelAsync(channel, {
        name: t(`push.channels.${channel}.name`),
        description: t(`push.channels.${channel}.description`),
        importance:
          channel === "security"
            ? N.AndroidImportance.HIGH
            : N.AndroidImportance.DEFAULT,
        // Never shows content on the lock screen beyond the generic text.
        lockscreenVisibility: N.AndroidNotificationVisibility.PRIVATE,
      });
    }
  }
}

/** The EAS project id: from the app config (set by `eas init`) or env. */
function projectId(): string | null {
  const fromConfig = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
    ?.eas?.projectId;
  return fromConfig ?? process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? null;
}

type GetToken = () => Promise<string | null>;

async function call(getToken: GetToken, method: "POST" | "DELETE", body: unknown) {
  const auth = await getToken();
  if (!auth) return false;
  const response = await apiFetch("/api/push/tokens", {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth}` },
    body: JSON.stringify(body),
  });
  return response.ok;
}

// Asking the system for the token always fires the "token changed" event,
// even when the token is the same: the device token last seen tells a real
// change apart, or registering would trigger itself forever.
let deviceToken: string | null = null;
// What the server was last told in this run ("token|language"): it's told
// again only when that changes, and at the next launch.
let registered: string | null = null;
let inFlight: Promise<string | null> | null = null;

/**
 * Gets this device's push token and registers it for the signed-in person
 * (with the app language). Only when permission is granted. Returns the
 * token, or null if it couldn't (no project id yet, offline…). Calls made
 * while one is running share it.
 */
export function registerForPush(
  getToken: GetToken,
  language: AppLanguage,
): Promise<string | null> {
  inFlight ??= register(getToken, language).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function register(getToken: GetToken, language: AppLanguage) {
  const N = load();
  if (!N || (await pushPermission()) !== "granted") return null;
  const id = projectId();
  if (!id) return null;
  try {
    const device = await N.getDevicePushTokenAsync();
    deviceToken = String(device.data);
    const { data } = await N.getExpoPushTokenAsync({
      projectId: id,
      devicePushToken: device,
    });
    const key = `${data}|${language}`;
    if (registered === key) return data;
    const ok = await call(getToken, "POST", {
      token: data,
      platform: Platform.OS === "ios" ? "ios" : "android",
      language,
    });
    if (!ok) return null;
    registered = key;
    preferences.set(TOKEN_KEY, data);
    return data;
  } catch {
    // Offline or the push service unreachable: retried at the next launch,
    // sign-in or language change.
    return null;
  }
}

/** Stops this device's notifications for the account (before sign-out). */
export async function unregisterFromPush(getToken: GetToken) {
  const token = currentPushToken();
  if (!token) return;
  try {
    await call(getToken, "DELETE", { token });
  } catch {
    // The server drops tokens the push service reports as gone anyway.
  }
  preferences.remove(TOKEN_KEY);
  registered = null;
}

/** Calls `listener` when the system rotates this device's push token. */
export function onPushTokenChange(listener: () => void) {
  const N = load();
  if (!N) return () => {};
  const subscription = N.addPushTokenListener((token) => {
    const next = String(token.data);
    // Our own request for the token (same token), or one still running.
    if (next === deviceToken || inFlight) return;
    deviceToken = next;
    listener();
  });
  return () => subscription.remove();
}

/** Asks the system; true if granted. */
export async function requestPushPermission(): Promise<boolean> {
  const N = load();
  if (!N) return false;
  const result = await N.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return (
    result.granted ||
    result.ios?.status === N.IosAuthorizationStatus.AUTHORIZED ||
    result.ios?.status === N.IosAuthorizationStatus.PROVISIONAL
  );
}

/**
 * After the person sends something they'll wait for: once, if they haven't
 * decided yet, a short explanation first, then the system prompt. "Not
 * now" is remembered; Settings → Notifications stays available.
 */
export async function offerNotifications(
  t: TFunction,
  onGranted: () => void,
): Promise<void> {
  if (preferences.get(ASKED_KEY)) return;
  if ((await pushPermission()) !== "undetermined") return;
  preferences.set(ASKED_KEY, new Date().toISOString());
  Alert.alert(t("notifications.prompt.title"), t("notifications.prompt.body"), [
    { text: t("notifications.prompt.notNow"), style: "cancel" },
    {
      text: t("notifications.prompt.allow"),
      onPress: async () => {
        if (await requestPushPermission()) onGranted();
      },
    },
  ]);
}

/** From Settings: ask, or send the person to the system settings. */
export async function changeNotifications(t: TFunction, onGranted: () => void) {
  const state = await pushPermission();
  if (state === "undetermined" || state === "denied") {
    if (await requestPushPermission()) onGranted();
    return;
  }
  if (state === "blocked") {
    Alert.alert(t("notifications.blockedTitle"), t("notifications.blockedBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.openSettings"), onPress: () => void Linking.openSettings() },
    ]);
    return;
  }
  // Granted: turning it off happens in the system settings.
  void Linking.openSettings();
}

/**
 * Taps: the one that launched the app (once), then any while it runs.
 * Each opens the screen it's about; `onOpen` hears which. Returns a cleanup.
 */
export function handleNotificationTaps(onOpen: (url: string) => void): () => void {
  const N = load();
  if (!N) return () => {};
  const openFrom = (response: ExpoNotifications.NotificationResponse | null) => {
    const url = response?.notification.request.content.data?.url;
    if (!isAllowedPushUrl(url)) return;
    router.push(url as never);
    onOpen(url);
  };
  const launched = N.getLastNotificationResponse();
  if (launched) {
    // After the first screen is in place.
    setTimeout(() => {
      openFrom(launched);
      void N.clearLastNotificationResponseAsync();
    }, 300);
  }
  const subscription = N.addNotificationResponseReceivedListener(openFrom);
  return () => subscription.remove();
}

/**
 * A notification arrived while the app is open (report or plan ready…):
 * screens showing that data refresh at once instead of at their next poll.
 * Returns a cleanup.
 */
export function onPushReceived(listener: () => void): () => void {
  const N = load();
  if (!N) return () => {};
  const subscription = N.addNotificationReceivedListener(() => listener());
  return () => subscription.remove();
}
