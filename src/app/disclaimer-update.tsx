import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { DisclaimerContent } from "@/components/onboarding/disclaimer-content";
import { confirmLanguage, useLanguage } from "@/i18n";
import { trackOnboardingFinished } from "@/lib/events/onboarding";
import { settleDisclaimer, type DisclaimerReason } from "@/lib/launch/disclaimer-gate";
import {
  acceptDisclaimer,
  acceptUpdatedDisclaimer,
  getSavedLanguage,
} from "@/lib/launch/launch-flow";

// The disclaimer on its own (src/lib/launch/disclaimer-gate.ts):
// - "capture": a recording made from a shortcut before onboarding was
//   finished. Accepting saves it and finishes onboarding (in the language
//   the app is showing); "Don't save" discards it.
// - "update": its text changed since it was accepted. Only this sheet, not
//   the whole onboarding again; it can't be dismissed.
export default function DisclaimerUpdateSheet() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { reason } = useLocalSearchParams<{ reason?: DisclaimerReason }>();
  const capture = reason === "capture";

  // Closed without an answer: that's a "no".
  useEffect(() => () => settleDisclaimer(false), []);

  const accept = () => {
    if (capture) {
      if (!getSavedLanguage()) confirmLanguage(language);
      trackOnboardingFinished();
      acceptDisclaimer();
    } else {
      acceptUpdatedDisclaimer();
    }
    settleDisclaimer(true);
    router.back();
  };

  return (
    <DisclaimerContent
      title={
        capture
          ? t("onboarding.guide.disclaimerTitle")
          : t("onboarding.disclaimerUpdate.title")
      }
      intro={
        capture
          ? t("onboarding.disclaimerUpdate.captureIntro")
          : t("onboarding.disclaimerUpdate.intro")
      }
      onConfirm={accept}
      secondary={
        capture
          ? {
              label: t("onboarding.disclaimerUpdate.dontSave"),
              onPress: () => {
                settleDisclaimer(false);
                router.back();
              },
            }
          : undefined
      }
    />
  );
}
