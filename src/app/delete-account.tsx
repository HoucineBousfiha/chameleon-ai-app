// Delete account, as a bottom sheet (opened from Profile). Three short points
// say what happens, one switch decides about this phone's incidents, and a
// red slide-to-confirm makes sure it's wanted, not a mis-tap. Face ID /
// passcode then confirms it's the account's owner holding the phone.
import { useAuth, useClerk } from "@clerk/expo";
import {
  authenticateAsync,
  getEnrolledLevelAsync,
  SecurityLevel,
} from "expo-local-authentication";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Switch, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { Pulse } from "@/components/ui/skeleton";
import { SlideToConfirm } from "@/components/ui/slide-to-confirm";
import { deleteMyAccount } from "@/lib/account/delete-account";
import { Sentry } from "@/lib/sentry";
import { usePalette } from "@/theme/use-palette";
import { showToast } from "@/lib/toast";

/** The phone's own lock confirms who is deleting. No lock: nothing to ask. */
async function confirmWithDevice(promptMessage: string, cancelLabel: string) {
  try {
    if ((await getEnrolledLevelAsync()) === SecurityLevel.NONE) return true;
    const result = await authenticateAsync({ promptMessage, cancelLabel });
    return result.success;
  } catch {
    return false;
  }
}

export default function DeleteAccountSheet() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const [eraseLocal, setEraseLocal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Remounting the slider resets it after a cancelled Face ID or a failure.
  const [attempt, setAttempt] = useState(0);

  const points = [
    t("profile.delete.pointAccount"),
    t("profile.delete.pointServer"),
    t("profile.delete.pointFinal"),
    t("billing.deleteAccountNote"),
    t("billing.deleteAccountTrialNote"),
  ];

  const onConfirm = async () => {
    const confirmed = await confirmWithDevice(
      t("profile.delete.prompt"),
      t("common.cancel"),
    );
    if (!confirmed) {
      setAttempt((n) => n + 1);
      return;
    }

    setDeleting(true);
    try {
      const result = await deleteMyAccount({
        getToken: () => getToken(),
        signOut: () => signOut(),
        eraseLocalIncidents: eraseLocal,
      });
      if (result === "failed") {
        setDeleting(false);
        setAttempt((n) => n + 1);
        showToast(t("profile.delete.failed"), "error");
        return;
      }
      // Close the sheet and Profile together, back to Home.
      router.dismissTo("/");
      if (result === "deleted") showToast(t("profile.delete.doneBody"));
    } catch (error) {
      setDeleting(false);
      setAttempt((n) => n + 1);
      Sentry.captureException(error, { tags: { feature: "account-delete" } });
      showToast(t("profile.delete.failed"), "error");
    }
  };

  return (
    // Android shows sheets in their own window: gestures need their own root.
    // Explicit style: the default flex: 1 would break fitToContents.
    <GestureHandlerRootView style={{ flexGrow: 0 }}>
      <View
        className="bg-sheet px-6 dark:bg-sheet-dark"
        style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
      >
        {Platform.OS === "android" ? (
          <View className="mt-3 h-1 w-10 self-center rounded-full bg-control dark:bg-control-dark" />
        ) : null}

        <View className="mt-7 h-12 w-12 items-center justify-center rounded-full bg-select dark:bg-select-dark">
          <SymbolView
            name={{ ios: "exclamationmark.triangle.fill", android: "warning" }}
            size={22}
            tintColor={palette.danger}
          />
        </View>

        <AppText
          weight="extrabold"
          accessibilityRole="header"
          className="mt-4 text-[26px] leading-[32px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left", letterSpacing: -0.4 }}
        >
          {t("profile.delete.title")}
        </AppText>

        <View className="mt-4 gap-3">
          {points.map((point) => (
            <View key={point} className="flex-row gap-3">
              <View className="mt-[9px] h-1.5 w-1.5 rounded-full bg-danger dark:bg-danger-dark" />
              <AppText
                className="flex-1 text-[16px] leading-[23px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {point}
              </AppText>
            </View>
          ))}
        </View>

        <View className="mt-6 flex-row items-center gap-3 rounded-[16px] border border-line p-3.5 dark:border-line-dark">
          <View className="flex-1">
            <AppText
              weight="semibold"
              className="text-[15px] text-ink dark:text-ink-dark"
              style={{ textAlign: "left" }}
            >
              {t("profile.delete.eraseToggle")}
            </AppText>
            <AppText
              className="mt-0.5 text-[13px] leading-[18px] text-muted dark:text-muted-dark"
              style={{ textAlign: "left" }}
            >
              {t("profile.delete.eraseHint")}
            </AppText>
          </View>
          <Switch
            style={{ alignSelf: "center" }}
            accessibilityLabel={t("profile.delete.eraseToggle")}
            value={eraseLocal}
            onValueChange={setEraseLocal}
            disabled={deleting}
            trackColor={{ true: palette.danger }}
          />
        </View>

        <View className="mt-7">
          {deleting ? (
            <View
              className="h-16 flex-row items-center justify-center gap-3"
              accessibilityLiveRegion="polite"
            >
              <Pulse active className="flex-row items-center gap-3">
                <SymbolView
                  name={{ ios: "trash", android: "delete" }}
                  size={18}
                  tintColor={palette.danger}
                />
                <AppText className="text-[15px] text-muted dark:text-muted-dark">
                  {t("profile.delete.deleting")}
                </AppText>
              </Pulse>
            </View>
          ) : (
            <SlideToConfirm
              key={attempt}
              tone="danger"
              label={t("profile.delete.slideLabel")}
              hint={t("profile.delete.slideHint")}
              accessibilityHint={t("profile.delete.slideA11yHint")}
              onConfirm={() => void onConfirm()}
            />
          )}
        </View>
      </View>
    </GestureHandlerRootView>
  );
}
