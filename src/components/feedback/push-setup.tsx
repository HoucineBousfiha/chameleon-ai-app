import { useAuth } from "@clerk/expo";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { useLanguage } from "@/i18n";
import {
  configureNotifications,
  handleNotificationTaps,
  onPushTokenChange,
  registerForPush,
} from "@/lib/push/notifications";
import { useGetToken } from "@/lib/auth/use-get-token";
import { Sentry } from "@/lib/sentry";

/**
 * Push notifications, app-wide: behaviour and Android channels (named in
 * the app language), taps that open the right screen, and this device's
 * registration for the signed-in person, refreshed when the language or
 * the token changes. Never asks for permission itself.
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

  useEffect(() => handleNotificationTaps(), []);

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
