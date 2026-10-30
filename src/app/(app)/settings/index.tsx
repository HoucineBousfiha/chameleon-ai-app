import { useAuth, useUser } from "@clerk/expo";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Platform, ScrollView, Switch, View } from "react-native";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppearancePicker } from "@/components/settings/appearance-picker";
import { RegionSection } from "@/components/settings/region-section";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";
import { trackAppearanceChanged } from "@/lib/events/settings";
import { resetOnboarding } from "@/lib/launch/launch-flow";
import { canDetectConnectionType } from "@/lib/network";
import { setWifiOnlyVideo, useWifiOnlyVideo } from "@/lib/upload-preferences";
import { usePalette } from "@/theme/use-palette";
import {
  setAppearance,
  useAppearance,
  type AppearanceSetting,
} from "@/theme/appearance";

// Only settings that work end to end live here. Subscription, privacy and
// account deletion are added with RevenueCat (Phase 11), the privacy policy
// and the server-side purge (Phase 9).
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { endonym } = useLanguage();
  const appearance = useAppearance();

  const version = Constants.expoConfig?.version ?? "–";

  const changeAppearance = (next: AppearanceSetting) => {
    trackAppearanceChanged(appearance, next);
    setAppearance(next);
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      {/* Settings is a tab, so "back" returns to the Home tab. */}
      <ScreenHeader
        title={t("settings.title")}
        onBack={() => router.navigate("/")}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 32,
        }}
      >
        <SettingsSection title={t("settings.preferences")}>
          <SettingsRow
            icon={{ ios: "globe", android: "language" }}
            label={t("settings.language")}
            value={endonym}
            onPress={() => router.push("/settings/language")}
          />
          <View className="pb-4">
            <SettingsRow
              icon={{ ios: "circle.lefthalf.filled", android: "contrast" }}
              label={t("settings.appearance")}
            />
            <View className="px-4">
              <AppearancePicker
                value={appearance}
                onChange={changeAppearance}
              />
            </View>
          </View>
        </SettingsSection>

        <RegionSection />

        <SettingsSection title={t("emergencyNumbers.section")}>
          <SettingsRow
            icon={{ ios: "phone.fill", android: "call" }}
            label={t("emergencyNumbers.title")}
            onPress={() => router.push("/settings/emergency")}
          />
        </SettingsSection>

        <UploadsSection />

        <SettingsSection title={t("settings.privacy")}>
          <SettingsRow
            icon={{ ios: "lock.shield.fill", android: "shield_lock" }}
            label={t("vault.title")}
            onPress={() => router.push("/settings/protection")}
          />
        </SettingsSection>

        <AccountSection />

        {/* QA tool, development builds only. */}
        {__DEV__ ? (
          <SettingsSection title={t("settings.developer")}>
            <SettingsRow
              icon={{ ios: "arrow.counterclockwise", android: "restart_alt" }}
              label={t("settings.resetOnboarding")}
              onPress={resetOnboarding}
            />
          </SettingsSection>
        ) : null}

        <View className="items-center pt-2">
          <AppText
            weight="semibold"
            className="text-[13px] text-muted dark:text-muted-dark"
          >
            {t("brand.name")}
          </AppText>
          <AppText className="mt-0.5 text-[13px] text-muted dark:text-muted-dark">
            {t("settings.version", { version })}
          </AppText>
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * "Upload videos on Wi-Fi only": an incident with a video waits for Wi-Fi
 * before it's sent (photos and voice notes go on any connection).
 */
function UploadsSection() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const wifiOnly = useWifiOnlyVideo();
  return (
    <SettingsSection
      title={t("settings.uploads.title")}
      footer={
        canDetectConnectionType()
          ? t("settings.uploads.wifiOnlyHint")
          : t("settings.uploads.needsUpdate")
      }
    >
      <SettingsRow
        icon={{ ios: "wifi", android: "wifi" }}
        label={t("settings.uploads.wifiOnly")}
        trailing={
          <Switch
            accessibilityLabel={t("settings.uploads.wifiOnly")}
            value={wifiOnly}
            onValueChange={setWifiOnlyVideo}
            trackColor={{ true: palette.electric, false: palette.control }}
            thumbColor={Platform.OS === "android" ? palette.onElectric : undefined}
          />
        }
      />
    </SettingsSection>
  );
}

/** Signed out: a way in. Signed in: who you are, and a way out. */
function AccountSection() {
  const { t } = useTranslation();
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();

  if (!isLoaded) return null;

  if (!isSignedIn) {
    return (
      <SettingsSection
        title={t("account.title")}
        footer={t("account.signInHint")}
      >
        <SettingsRow
          icon={{ ios: "person.crop.circle", android: "person" }}
          label={t("account.signIn")}
          onPress={() => router.push("/sign-in")}
        />
      </SettingsSection>
    );
  }

  return (
    <SettingsSection title={t("account.title")}>
      <SettingsRow
        icon={{ ios: "person.crop.circle.fill", android: "person" }}
        label={user?.fullName?.trim() || t("profile.title")}
        value={user?.primaryEmailAddress?.emailAddress}
        onPress={() => router.push("/profile")}
      />
    </SettingsSection>
  );
}
