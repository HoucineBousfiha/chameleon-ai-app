import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

/** On the report: the way to the next steps (guidance), near the top. */
export function NextStepsCard({ incidentId }: { incidentId: string }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t("guidance.entry.title")}. ${t("guidance.entry.button")}`}
      onPress={() =>
        router.push({ pathname: "/incident/[id]/guidance", params: { id: incidentId } })
      }
      className="mt-3 flex-row items-center gap-3 rounded-[16px] bg-electric px-4 py-3.5 active:opacity-90 dark:bg-electric-dark"
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-on-electric/20 dark:bg-on-electric-dark/20">
        <SymbolView
          name={{ ios: "signpost.right.fill", android: "assistant_direction" }}
          size={20}
          tintColor={palette.onElectric}
        />
      </View>
      <View className="flex-1 gap-0.5">
        <AppText
          weight="bold"
          className="text-[16px] text-on-electric dark:text-on-electric-dark"
          style={{ textAlign: "left" }}
        >
          {t("guidance.entry.title")}
        </AppText>
        <AppText
          className="text-[13px] leading-[18px] text-on-electric opacity-90 dark:text-on-electric-dark"
          style={{ textAlign: "left" }}
        >
          {t("guidance.entry.body")}
        </AppText>
      </View>
      <ChevronForwardIcon size={20} color={palette.onElectric} rtl={rtl} />
    </Pressable>
  );
}
