import { useTranslation } from "react-i18next";
import { Pressable, useWindowDimensions, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { CheckIcon } from "@/components/ui/icons";
import { LottieIllustration } from "@/components/ui/lottie-illustration";
import { appFileUrl } from "@/lib/imagekit";
import { usePalette } from "@/theme/use-palette";

// "AI is analyzing your incident" (design/ai-analyse-screen-ui.png). Every
// step reflects real progress: the phone's uploads, the server's check of
// each stored file, then the analysis itself. The design's last step
// ("Preparing your guide") belongs to the separate Guidance step, so it
// isn't shown; the report appears when the analysis is done.
//
// The illustration (design/onboarding/illustrations, "analyzing" scene): the
// chameleon's eye reads each piece of evidence orbiting it, and the facets
// take on that evidence's colour one after another.

export type StepState = "done" | "active" | "pending";
export type AnalysisStep = {
  key: string;
  label: string;
  state: StepState;
  /** Under an active step, e.g. "2 of 3 · 40%". */
  detail?: string | null;
};

// Width of the illustration in pt; its height follows the 560 × 440 canvas.
const ILLUSTRATION_MAX_WIDTH = 300;

function AnalyzingIllustration() {
  const { scheme } = usePalette();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth - 48, ILLUSTRATION_MAX_WIDTH);
  return (
    <LottieIllustration
      url={appFileUrl(`/app-assets/report/analyzing-${scheme}.json`)}
      width={width}
    />
  );
}

function StepMarker({ state }: { state: StepState }) {
  const { palette } = usePalette();
  if (state === "done") {
    return (
      <View className="h-9 w-9 items-center justify-center rounded-full bg-success dark:bg-success-dark">
        <CheckIcon size={16} color={palette.onElectric} />
      </View>
    );
  }
  if (state === "active") {
    return (
      <View className="h-9 w-9 items-center justify-center rounded-full bg-select dark:bg-select-dark">
        <View className="h-5 w-5 rounded-full bg-electric dark:bg-electric-dark" />
      </View>
    );
  }
  return (
    <View className="h-9 w-9 items-center justify-center">
      <View className="h-8 w-8 rounded-full border-2 border-control dark:border-control-dark" />
    </View>
  );
}

export function AnalyzingView({
  steps,
  note,
  noteAction,
  title,
  subtitle,
}: {
  steps: AnalysisStep[];
  /** Under the list, e.g. "You can leave this screen". */
  note?: string;
  /** A link under the note, e.g. "Turn on notifications". */
  noteAction?: { label: string; onPress: () => void };
  /** Defaults to the analysis wording (the guidance plan has its own). */
  title?: string;
  subtitle?: string;
}) {
  const { t } = useTranslation();
  return (
    <View className="items-center pt-4">
      <AppText
        weight="extrabold"
        accessibilityRole="header"
        className="text-center text-[28px] leading-[34px] text-ink dark:text-ink-dark"
      >
        {title ?? t("report.analyzing.title")}
      </AppText>
      <AppText className="mt-2 text-center text-[16px] text-muted dark:text-muted-dark">
        {subtitle ?? t("report.analyzing.subtitle")}
      </AppText>

      <View className="my-6">
        <AnalyzingIllustration />
      </View>

      <View className="self-stretch px-6">
        {steps.map((step, i) => (
          <View
            key={step.key}
            accessibilityLabel={`${step.label}, ${t(`report.analyzing.state.${step.state}`)}`}
            accessible
          >
            <View className="flex-row items-center gap-4">
              <StepMarker state={step.state} />
              <View className="flex-1">
                <AppText
                  weight={step.state === "active" ? "semibold" : "medium"}
                  className={
                    step.state === "pending"
                      ? "text-[17px] text-muted dark:text-muted-dark"
                      : "text-[17px] text-ink dark:text-ink-dark"
                  }
                  style={{ textAlign: "left" }}
                >
                  {step.label}
                </AppText>
                {step.state === "active" ? (
                  <AppText
                    className="mt-0.5 text-[14px] text-electric dark:text-electric-dark"
                    style={{ textAlign: "left" }}
                  >
                    {step.detail ?? t("report.analyzing.inProgress")}
                  </AppText>
                ) : null}
              </View>
            </View>
            {i < steps.length - 1 ? (
              <View className="my-1 ms-[17px] h-6 w-[2px] bg-line dark:bg-line-dark" />
            ) : null}
          </View>
        ))}
      </View>

      {note ? (
        <AppText className="mt-8 px-6 text-center text-[13px] leading-[19px] text-muted dark:text-muted-dark">
          {note}
        </AppText>
      ) : null}
      {noteAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={noteAction.onPress}
          className="mt-3 h-11 items-center justify-center rounded-full bg-select px-5 active:opacity-70 dark:bg-select-dark"
        >
          <AppText weight="semibold" className="text-[15px] text-electric dark:text-electric-dark">
            {noteAction.label}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
