// PLACEHOLDER: the 2-screen intro + disclaimer (PLAN.md Phase 4) replaces this.
// It only exists so the language picker has somewhere to go and onboarding can be finished.
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand/brand-lockup";
import { OrganicBackground } from "@/components/splash/organic-background";
import { Reveal } from "@/components/splash/reveal";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { completeOnboarding } from "@/lib/launch/launch-flow";

export default function IntroScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1">
      <OrganicBackground flow="first" />
      <View
        className="flex-1 justify-between px-[30px]"
        style={{
          paddingTop: insets.top + 22,
          paddingBottom: insets.bottom + 24,
        }}
      >
        <View>
          <BrandLockup variant="stacked" />
          <Reveal slot={0}>
            <AppText
              weight="extrabold"
              accessibilityRole="header"
              className="mt-10 text-[34px] leading-[40px] text-ink dark:text-ink-dark"
              style={{ textAlign: "left" }}
            >
              {t("onboarding.intro.title")}
            </AppText>
          </Reveal>
          <Reveal slot={1}>
            <AppText
              className="mt-3 text-[17px] leading-[24px] text-muted dark:text-muted-dark"
              style={{ textAlign: "left" }}
            >
              {t("onboarding.intro.body")}
            </AppText>
          </Reveal>
        </View>
        <Reveal slot={2}>
          <PrimaryButton
            label={t("onboarding.intro.finish")}
            forward
            onPress={() => completeOnboarding()}
          />
        </Reveal>
      </View>
    </View>
  );
}
