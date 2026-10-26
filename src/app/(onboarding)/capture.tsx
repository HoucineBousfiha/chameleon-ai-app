import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { FeatureRow } from "@/components/onboarding/feature-row";
import { OnboardingScaffold } from "@/components/onboarding/onboarding-scaffold";
import { FingerprintIcon, LockIcon, PhoneIcon } from "@/components/ui/icons";
import { PrimaryButton } from "@/components/ui/primary-button";

// Intro 1: what recording does, and that it needs no account.
export default function CaptureIntroScreen() {
  const { t } = useTranslation();

  return (
    <OnboardingScaffold
      step={1}
      illustration="capture"
      title={t("onboarding.capture.title")}
      body={t("onboarding.capture.body")}
      footer={
        <PrimaryButton
          label={t("onboarding.next")}
          forward
          onPress={() => router.push("/guide")}
        />
      }
    >
      <View className="gap-4">
        <FeatureRow icon={PhoneIcon} label={t("onboarding.capture.offline")} />
        <FeatureRow icon={LockIcon} label={t("onboarding.capture.private")} />
        <FeatureRow
          icon={FingerprintIcon}
          label={t("onboarding.capture.proof")}
        />
      </View>
    </OnboardingScaffold>
  );
}
