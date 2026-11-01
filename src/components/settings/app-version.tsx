import Constants from "expo-constants";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";

/** The app's name and version, at the bottom of Settings and Profile. */
export function AppVersion() {
  const { t } = useTranslation();
  const version = Constants.expoConfig?.version ?? "–";
  return (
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
  );
}
