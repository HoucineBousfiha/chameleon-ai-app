import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";

import { FastAccessGuide } from "@/components/fast-access/fast-access-guide";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppText } from "@/components/ui/app-text";

/** Settings → Open the camera faster: the onboarding's shortcuts guide, to come back to. */
export default function FastAccessScreen() {
  const { t } = useTranslation();
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("fastAccess.guide.title")} onBack={() => router.back()} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 4, paddingBottom: 40 }}
      >
        <AppText className="mb-4 text-[15px] leading-[21px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {t("fastAccess.guide.intro")}
        </AppText>
        <FastAccessGuide />
      </ScrollView>
    </View>
  );
}
