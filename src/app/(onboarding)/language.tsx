import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand/brand-lockup";
import { EmergencyCallButton } from "@/components/onboarding/emergency-call-button";
import { LanguageOption } from "@/components/onboarding/language-option";
import { prefetchOnboardingIllustrations } from "@/components/onboarding/onboarding-illustration";
import { useIntro } from "@/components/splash/intro";
import { OrganicBackground } from "@/components/splash/organic-background";
import { Reveal } from "@/components/splash/reveal";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { confirmLanguage, previewLanguage, useLanguage } from "@/i18n";
import { LANGUAGE_ORDER, type AppLanguage } from "@/i18n/languages";
import {
  trackLanguageConfirmed,
  trackOnboardingStarted,
  trackStepViewed,
} from "@/lib/events/onboarding";
import { usePalette } from "@/theme/use-palette";

// Reveal order, top to bottom, after the lockup has formed.
const SLOT = {
  slogan: 0,
  title: 1,
  firstOption: 2,
  cta: 2 + LANGUAGE_ORDER.length,
} as const;

export default function LanguageScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { interactive } = useIntro();
  // Starts on the device language (or the saved one). Tapping an option
  // previews it live, RTL included; Continue saves it.
  const { language: current } = useLanguage();
  const [selected, setSelected] = useState<AppLanguage>(current);
  // What we suggested before the user touched anything.
  const [suggested] = useState<AppLanguage>(current);

  useFocusEffect(
    useCallback(() => {
      trackOnboardingStarted();
      trackStepViewed("language");
    }, []),
  );

  // The next screens' illustrations download while the user picks.
  const { scheme } = usePalette();
  useEffect(() => {
    prefetchOnboardingIllustrations(scheme);
  }, [scheme]);

  const select = (language: AppLanguage) => {
    setSelected(language);
    previewLanguage(language);
  };

  const onContinue = () => {
    confirmLanguage(selected);
    trackLanguageConfirmed(selected, suggested);
    router.push("/capture");
  };

  return (
    <View className="flex-1">
      <OrganicBackground flow="first" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        bounces={false}
        pointerEvents={interactive ? "auto" : "none"}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + 22,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 30,
        }}
      >
        <BrandLockup variant="stacked" />

        <Reveal slot={SLOT.slogan}>
          <AppText
            weight="medium"
            className="mt-5 text-center text-[17px] leading-[22px] text-ink dark:text-ink-dark"
          >
            {t("onboarding.language.slogan")}
          </AppText>
        </Reveal>

        <Reveal slot={SLOT.title}>
          <AppText
            weight="extrabold"
            accessibilityRole="header"
            className="mt-6 text-[34px] leading-[40px] text-ink dark:text-ink-dark"
            // `left` is the reading start: React Native swaps it in RTL layouts.
            style={{ textAlign: "left", letterSpacing: -0.6 }}
          >
            {t("onboarding.language.title")}
          </AppText>
        </Reveal>

        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t("onboarding.language.listLabel")}
          className="mt-5 gap-3"
        >
          {LANGUAGE_ORDER.map((language, i) => (
            <Reveal key={language} slot={SLOT.firstOption + i}>
              <LanguageOption
                language={language}
                selected={language === selected}
                onSelect={select}
              />
            </Reveal>
          ))}
        </View>

        <View className="mt-8">
          <Reveal slot={SLOT.cta}>
            <PrimaryButton
              label={t("onboarding.language.continue")}
              forward
              onPress={onContinue}
            />
          </Reveal>
        </View>
      </ScrollView>

      {/* Over the content, so the logo stays centred. */}
      <View
        className="absolute end-5"
        style={{ top: insets.top + 6 }}
        pointerEvents={interactive ? "box-none" : "none"}
      >
        <EmergencyCallButton />
      </View>
    </View>
  );
}
