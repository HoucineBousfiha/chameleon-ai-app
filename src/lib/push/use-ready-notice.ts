import { useAuth } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState } from "react-native";

import { useLanguage } from "@/i18n";
import { useGetToken } from "@/lib/auth/use-get-token";
import {
  changeNotifications,
  pushPermission,
  registerForPush,
  type PushPermission,
} from "@/lib/push/notifications";
import { showToast } from "@/lib/toast";

/**
 * What to tell the person while a report or plan is being prepared: they
 * can leave, and whether a notification will tell them it's ready. With
 * notifications on, a promise we keep; otherwise, a way to turn them on
 * (the system prompt, or Settings if they were refused before). Read again
 * when the person comes back from Settings.
 */
export function useReadyNotice(kind: "report" | "plan"): {
  text: string;
  action?: { label: string; onPress: () => void };
} {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { isSignedIn } = useAuth();
  const getToken = useGetToken();
  const [permission, setPermission] = useState<PushPermission | null>(null);

  const read = useCallback(() => {
    void pushPermission().then(setPermission, () => setPermission("unavailable"));
  }, []);
  useFocusEffect(read);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") read();
    });
    return () => subscription.remove();
  }, [read]);

  // Unknown yet, or a build without notifications: the plain wording.
  if (permission === null || permission === "unavailable") {
    return { text: t(kind === "report" ? "report.analyzing.leave" : "guidance.preparing.leave") };
  }
  if (permission === "granted") return { text: t(`push.notice.${kind}On`) };
  return {
    text: t(`push.notice.${kind}Off`),
    action: {
      label: t("push.notice.turnOn"),
      onPress: () =>
        void changeNotifications(t, () => {
          read();
          if (!isSignedIn) return;
          void registerForPush(getToken, language).then(
            (token) => token && showToast(t("toast.notificationsOn")),
          );
        }),
    },
  };
}
