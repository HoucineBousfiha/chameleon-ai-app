import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { DisclaimerContent } from "@/components/onboarding/disclaimer-content";
import {
  trackOnboardingFinished,
  trackStepViewed,
} from "@/lib/events/onboarding";
import { acceptDisclaimer } from "@/lib/launch/launch-flow";

// The last onboarding step, shown as a bottom sheet over "We'll guide you".
// Sliding to confirm records the accepted version and finishes onboarding;
// the root layout then swaps to Home and this sheet goes with the onboarding stack.
export default function DisclaimerSheet() {
  const { t } = useTranslation();

  useEffect(() => {
    trackStepViewed("disclaimer");
  }, []);

  return (
    <DisclaimerContent
      title={t("onboarding.guide.disclaimerTitle")}
      onConfirm={() => {
        // Queue the events first: accepting unmounts onboarding.
        trackOnboardingFinished();
        acceptDisclaimer();
      }}
    />
  );
}
