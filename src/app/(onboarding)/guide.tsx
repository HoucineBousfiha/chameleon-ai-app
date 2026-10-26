import { router } from "expo-router";
import { useTranslation } from "react-i18next";

import { OnboardingScaffold } from "@/components/onboarding/onboarding-scaffold";
import { PrimaryButton } from "@/components/ui/primary-button";

// Intro 2: what the AI guidance is. Next opens the disclaimer sheet, the last
// onboarding step.
export default function GuideIntroScreen() {
  const { t } = useTranslation();

  return (
    <OnboardingScaffold
      step={2}
      illustration="guide"
      title={t("onboarding.guide.title")}
      body={t("onboarding.guide.body")}
      footer={
        <PrimaryButton
          label={t("onboarding.next")}
          forward
          onPress={() => router.push("/disclaimer")}
        />
      }
    />
  );
}
