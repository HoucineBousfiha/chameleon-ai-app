import { reloadAppAsync } from "expo";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { LanguageOption } from "@/components/onboarding/language-option";
import { confirmLanguage, confirmLanguageForReload, useLanguage } from "@/i18n";
import { LANGUAGES, type AppLanguage } from "@/i18n/languages";
import { useLanguageOptions } from "@/i18n/use-language-options";
import { trackLanguageChanged } from "@/lib/events/settings";
import { Sentry } from "@/lib/sentry";

// Same options as the onboarding picker (Darija only in Morocco). Within the
// same direction (English ↔ French, Arabic ↔ Darija) a tap applies the
// language at once and goes back to Settings. Between left-to-right and right-to-left, a dialog first
// explains that the layout flips and the app restarts by itself, then it
// saves the choice and reloads the app.
export default function SettingsLanguageScreen() {
  const { t } = useTranslation();
  const { language: current } = useLanguage();
  const options = useLanguageOptions(current);

  const select = (language: AppLanguage) => {
    if (language === current) {
      router.back();
      return;
    }
    const toRtl = LANGUAGES[language].rtl;
    if (toRtl === LANGUAGES[current].rtl) {
      trackLanguageChanged(current, language);
      confirmLanguage(language);
      router.back();
      return;
    }
    const name = LANGUAGES[language].endonym;
    Alert.alert(
      t("settings.directionChange.title", { language: name }),
      t(
        toRtl
          ? "settings.directionChange.toRtl"
          : "settings.directionChange.toLtr",
        { language: name },
      ),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("settings.directionChange.confirm"),
          onPress: () => {
            trackLanguageChanged(current, language);
            confirmLanguageForReload(language);
            reloadAppAsync("Language direction changed").catch((error) => {
              // Couldn't reload: apply it live; the native parts follow at
              // the next launch.
              Sentry.captureException(error, { tags: { feature: "language" } });
              confirmLanguage(language);
              router.back();
            });
          },
        },
      ],
    );
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader
        title={t("settings.language")}
        onBack={() => router.back()}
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
        <View className="gap-3">
          {options.map((language) => (
            <LanguageOption
              key={language}
              language={language}
              selected={language === current}
              onSelect={select}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
