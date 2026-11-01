// "Update the app": this build is older than the server still serves
// (HTTP 426, src/lib/app-update.ts). Recording, saved evidence and the
// emergency numbers work without the server, so nothing is blocked: the
// emergency numbers are right here, and "Not now" goes back to the app.
// Only the store can update a native build; before the app is listed
// (testers' builds) the screen says to install the version they were sent.
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmergencyStrip } from "@/components/emergency/emergency-strip";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { appVersion } from "@/lib/app-update";
import { goBack } from "@/lib/navigation";
import { storePage } from "@/lib/review/store-link";
import { showToast } from "@/lib/toast";
import { usePalette } from "@/theme/use-palette";

export default function UpdateAppScreen() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const store = storePage();

  const openStore = () => {
    if (!store) return;
    Linking.openURL(store).catch(() =>
      showToast(t("toast.pageFailed"), "error"),
    );
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          paddingHorizontal: 24,
          paddingTop: insets.top + 24,
          paddingBottom: 24,
        }}
      >
        <View className="items-center">
          <SymbolView
            name={{ ios: "arrow.down.app", android: "system_update" }}
            size={48}
            tintColor={palette.electric}
          />
          <AppText
            weight="bold"
            accessibilityRole="header"
            className="mt-5 text-center text-[24px] text-ink dark:text-ink-dark"
          >
            {t("updateApp.title")}
          </AppText>
          <AppText className="mt-3 text-center text-[15px] leading-[22px] text-muted dark:text-muted-dark">
            {t("updateApp.body")}
          </AppText>
          <AppText className="mt-3 text-center text-[15px] leading-[22px] text-muted dark:text-muted-dark">
            {t("updateApp.stillWorks")}
          </AppText>
          {store ? null : (
            <AppText className="mt-3 text-center text-[15px] leading-[22px] text-ink dark:text-ink-dark">
              {t("updateApp.tester")}
            </AppText>
          )}
          <AppText className="mt-4 text-center text-[13px] text-muted dark:text-muted-dark">
            {t("settings.version", { version: appVersion })}
          </AppText>
        </View>
      </ScrollView>

      <View style={{ paddingBottom: insets.bottom + 12 }} className="gap-3 px-6">
        {store ? (
          <PrimaryButton label={t("updateApp.update")} onPress={openStore} />
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={goBack}
          className="items-center py-3"
        >
          <AppText
            weight="semibold"
            className="text-[16px] text-electric dark:text-electric-dark"
          >
            {t("updateApp.notNow")}
          </AppText>
        </Pressable>
        <EmergencyStrip screen="update" />
      </View>
    </View>
  );
}
