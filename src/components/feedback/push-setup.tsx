import { useAuth } from "@clerk/expo";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AppState } from "react-native";

import { useLanguage } from "@/i18n";
import { markOpened, refreshInbox, resetInbox } from "@/lib/notifications/inbox";
import {
  configureNotifications,
  handleNotificationTaps,
  onPushReceived,
  onPushTokenChange,
  registerForPush,
} from "@/lib/push/notifications";
import { useGetToken } from "@/lib/auth/use-get-token";
import { Sentry } from "@/lib/sentry";

/**
 * Push notifications, app-wide: behaviour and Android channels (named in
 * the app language), taps that open the right screen, and this device's
 * registration for the signed-in person, refreshed when the language or
 * the token changes. Never asks for permission itself. Keeps the in-app
 * inbox current too: read at sign-in, when the app comes back, and when a
 * notification arrives; a tapped one counts as read.
 */
export function PushSetup() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { isLoaded, isSignedIn } = useAuth();
  const getToken = useGetToken();

  useEffect(() => {
    configureNotifications(t).catch((error) =>
      Sentry.captureException(error, { tags: { feature: "push" } }),
    );
  }, [t, language]);

  // Once: the tap that launched the app is handled when this mounts.
  const signedIn = useRef(isSignedIn);
  useEffect(() => {
    signedIn.current = isSignedIn;
  }, [isSignedIn]);
  useEffect(
    () =>
      handleNotificationTaps((url) => {
        if (signedIn.current) void markOpened(getToken, url);
      }),
    [getToken],
  );

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) return resetInbox();
    const refresh = () => void refreshInbox(getToken);
    refresh();
    const appState = AppState.addEventListener("change", (next) => {
      if (next === "active") refresh();
    });
    const received = onPushReceived(refresh);
    return () => {
      appState.remove();
      received();
    };
  }, [getToken, isLoaded, isSignedIn]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    const register = () => {
      void registerForPush(() => getToken(), language);
    };
    register();
    return onPushTokenChange(register);
  }, [getToken, isLoaded, isSignedIn, language]);

  return null;
}
