import Constants from "expo-constants";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppearancePicker } from "@/components/settings/appearance-picker";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";
import { trackAppearanceChanged } from "@/lib/events/settings";
import { resetOnboarding } from "@/lib/launch/launch-flow";
import {
  setAppearance,
  useAppearance,
  type AppearanceSetting,
} from "@/theme/appearance";

// Only settings that work end to end live here. Account, subscription,
// privacy and account deletion are added with sign-in (Phase 3), RevenueCat
// (Phase 11) and the privacy policy.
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
