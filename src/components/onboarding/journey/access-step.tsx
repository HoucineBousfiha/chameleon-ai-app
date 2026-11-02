import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { FastAccessGuide } from "@/components/fast-access/fast-access-guide";
import { type StepProps } from "@/components/onboarding/journey/intro-steps";
import { StepFrame } from "@/components/onboarding/journey/kit";
import { usePersonalized } from "@/components/onboarding/journey/mirror-step";
import { preloadScene } from "@/components/onboarding/journey/practice-scene";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";

/** After the practice: next time, the camera is one tap away. */
export function AccessStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { scene } = usePersonalized();
  useEffect(() => preloadScene(scene), [scene]);
  return (
    <StepFrame
      title={t("onboarding.journey.access.title")}
      body={t("onboarding.journey.access.body")}
      footer={
        <>
          <AppText className="mb-2.5 text-center text-[13px] leading-[18px] text-muted dark:text-muted-dark">
            {t("onboarding.journey.access.note")}
          </AppText>
          <PrimaryButton label={t("onboarding.language.continue")} forward onPress={onNext} />
        </>
      }
    >
      <View className="mt-3">
        <FastAccessGuide scene={scene} />
      </View>
    </StepFrame>
  );
}

