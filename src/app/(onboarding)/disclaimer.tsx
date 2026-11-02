import { router } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { DisclaimerContent } from "@/components/onboarding/disclaimer-content";
import { trackDisclaimerAccepted, trackStepViewed } from "@/lib/events/onboarding";
import { recordDisclaimerAcceptance } from "@/lib/launch/launch-flow";
import { goToStep } from "@/lib/onboarding/journey";

// A bottom sheet over the journey's summary. Sliding to confirm records the
// accepted version; the journey goes on, upfront about the price.
export default function DisclaimerSheet() {
  const { t } = useTranslation();

  useEffect(() => {
    trackStepViewed("disclaimer");
  }, []);

  return (
    <DisclaimerContent
      title={t("onboarding.guide.disclaimerTitle")}
      onConfirm={() => {
        trackDisclaimerAccepted();
        recordDisclaimerAcceptance();
        goToStep("paid");
        router.back();
      }}
    />
  );
}
