// PLACEHOLDER: the real Home (Record button, incident list, emergency strip)
// comes in PLAN.md Phase 4. The header lockup is final: the every-launch splash lands in it.
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand/brand-lockup";
import { OrganicBackground } from "@/components/splash/organic-background";
import { Reveal } from "@/components/splash/reveal";
import { AppText } from "@/components/ui/app-text";
import { resetOnboarding } from "@/lib/launch/launch-flow";

export default function HomeScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1">
      <OrganicBackground flow="home" />
      <View
        className="flex-1 px-4"
        style={{
          paddingTop: insets.top + 6,
          paddingBottom: insets.bottom + 16,
        }}
      >
        <View className="flex-row items-center py-1.5">
          <BrandLockup variant="horizontal" />
        </View>

        <View className="flex-1 items-center justify-center">
          <Reveal slot={0}>
            <AppText
              weight="semibold"
              className="text-center text-[17px] text-muted dark:text-muted-dark"
            >
              {t("home.comingSoon")}
            </AppText>
          </Reveal>
        </View>

        {__DEV__ ? (
          <Pressable
            accessibilityRole="button"
            onPress={resetOnboarding}
            className="items-center py-3"
          >
            <AppText
              weight="medium"
              className="text-[15px] text-electric dark:text-electric-dark"
            >
              {t("home.resetOnboarding")}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
