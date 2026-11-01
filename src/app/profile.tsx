// Profile: who is signed in, and the account actions. Deleting happens in its
// own sheet (delete-account.tsx): explanation, slide to confirm, Face ID.
import { useAuth, useClerk, useUser } from "@clerk/expo";
import { router, useIsFocused } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";

import { Avatar } from "@/components/account/avatar";
import { PlanSummaryCard } from "@/components/billing/plan-summary-card";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppVersion } from "@/components/settings/app-version";
import { RegionSection } from "@/components/settings/region-section";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { AppText } from "@/components/ui/app-text";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { track } from "@/lib/events/track";
import { deleteAllIncidents } from "@/lib/incidents/repository";
import { unregisterFromPush } from "@/lib/push/notifications";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";
import { closeAllEvidence } from "@/lib/vault/vault";

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const focused = useIsFocused();

  // Signed out while this screen is showing: leave it. (After a deletion the
  // sheet on top navigates home itself.)
  const signedOut = isLoaded && !isSignedIn;
  useEffect(() => {
    if (signedOut && focused && router.canGoBack()) router.back();
  }, [signedOut, focused]);
  if (signedOut) return null;

  const email = user?.primaryEmailAddress?.emailAddress ?? null;
  const name = user?.fullName?.trim() || null;
  const memberSince = user?.createdAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(
        user.createdAt,
      )
    : null;

  // A decision (PLAN.md sign-in rules): keep this device's incidents, or
  // remove them. Copies sent for analysis stay with the account either way.
  const finishSignOut = async (removeLocal: boolean) => {
    // This device stops receiving the account's notifications.
    await unregisterFromPush(() => getToken());
    await signOut();
    track("app/auth.signed-out", {});
    if (removeLocal) {
      try {
        closeAllEvidence();
        await deleteAllIncidents();
        showToast(t("toast.signedOutRemoved"));
      } catch (error) {
        Sentry.captureException(error, { tags: { feature: "sign-out" } });
        showToast(t("account.removeFailed"), "error");
      }
      return;
    }
    showToast(t("toast.signedOut"));
  };

  const confirmSignOut = () => {
    Alert.alert(t("account.signOutTitle"), t("account.signOutChoiceBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("account.signOutKeep"),
        onPress: () => void finishSignOut(false),
      },
      {
        text: t("account.signOutRemove"),
        style: "destructive",
        onPress: () => void finishSignOut(true),
      },
    ]);
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("profile.title")} onBack={() => router.back()} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
      >
        <View className="items-center pb-7 pt-4">
          <Avatar size={96} />
          {!user ? (
            <SkeletonScreen>
              <View className="mt-4 items-center gap-2.5">
                <Skeleton width={180} height={22} radius={11} />
                <Skeleton width={220} height={15} radius={8} />
                <Skeleton width={140} height={12} radius={6} />
              </View>
            </SkeletonScreen>
          ) : null}
          {name ? (
            <AppText
              weight="extrabold"
              className="mt-4 text-center text-[22px] text-ink dark:text-ink-dark"
            >
              {name}
            </AppText>
          ) : null}
          {email ? (
            <AppText
              className={`text-center text-[15px] text-muted dark:text-muted-dark ${
                name ? "mt-1" : "mt-4"
              }`}
            >
              {email}
            </AppText>
          ) : null}
          {memberSince ? (
            <AppText className="mt-2 text-center text-[13px] text-muted dark:text-muted-dark">
              {t("profile.memberSince", { date: memberSince })}
            </AppText>
          ) : null}
        </View>

        <PlanSummaryCard />

        <RegionSection />

        {email ? (
          <SettingsSection>
            <SettingsRow
              icon={{ ios: "key", android: "key" }}
              label={
                user?.passwordEnabled
                  ? t("profile.password.change")
                  : t("profile.password.set")
              }
              onPress={() => router.push("/change-password")}
            />
          </SettingsSection>
        ) : null}

        <SettingsSection>
          <SettingsRow
            icon={{
              ios: "rectangle.portrait.and.arrow.right",
              android: "logout",
            }}
            label={t("account.signOut")}
            onPress={confirmSignOut}
          />
        </SettingsSection>

        <SettingsSection>
          <SettingsRow
            icon={{ ios: "trash", android: "delete" }}
            label={t("profile.delete.button")}
            destructive
            onPress={() => router.push("/delete-account")}
          />
        </SettingsSection>

        <AppVersion />
      </ScrollView>
    </View>
  );
}
