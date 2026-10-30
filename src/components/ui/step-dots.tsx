import { useTranslation } from "react-i18next";
import { View } from "react-native";

/** Progress through a short sequence: the current step is a wider pill. */
export function StepDots({ step, total }: { step: number; total: number }) {
  const { t } = useTranslation();

  return (
    <View
      accessible
      accessibilityLabel={t("onboarding.step", { current: step, total })}
      className="flex-row items-center justify-center gap-2"
    >
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          className={`h-2 rounded-full ${
            i + 1 === step
              ? "w-6 bg-electric dark:bg-electric-dark"
              : "w-2 bg-control dark:bg-control-dark"
          }`}
        />
      ))}
    </View>
  );
}
