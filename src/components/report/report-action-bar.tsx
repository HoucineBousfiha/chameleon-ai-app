import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { Pulse } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

/**
 * The report's sticky bar: "What to do next" always in reach while reading,
 * and, only when something changed since the report, a slim strip above it
 * saying what's new with an "Update" button. One main action; the update
 * is a side note, not a rival.
 */
export function ReportActionBar({
  incidentId,
  update,
}: {
  incidentId: string;
  /** Present only when the analysis would see something new. */
  update?: {
    summary: string;
    /** What the update costs in credits, said before the tap. */
    cost?: string;
    onPress: () => void;
    busy: boolean;
  };
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();

  return (
    <View className="gap-2.5">
      {update ? (
        <View className="flex-row items-center gap-2.5 rounded-[14px] bg-select px-3 py-2 dark:bg-select-dark">
          <SymbolView
            name={{ ios: "arrow.triangle.2.circlepath", android: "sync" }}
            size={16}
            tintColor={palette.electric}
          />
          <View className="flex-1">
            <AppText
              numberOfLines={2}
              className="text-[13px] leading-[18px] text-ink dark:text-ink-dark"
              style={{ textAlign: "left" }}
            >
              {update.summary}
            </AppText>
            {update.cost ? (
              <AppText
                numberOfLines={1}
                className="text-[12px] leading-[16px] text-muted dark:text-muted-dark"
                style={{ textAlign: "left" }}
              >
                {update.cost}
              </AppText>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t("report.update")}. ${update.summary}${update.cost ? `. ${update.cost}` : ""}`}
            accessibilityState={{ busy: update.busy, disabled: update.busy }}
            disabled={update.busy}
            onPress={update.onPress}
            className="h-9 items-center justify-center rounded-full border border-electric bg-sheet px-3.5 active:opacity-70 dark:border-electric-dark dark:bg-sheet-dark"
          >
            <Pulse active={update.busy}>
              <AppText weight="semibold" className="text-[14px] text-electric dark:text-electric-dark">
                {t("report.updateShort")}
              </AppText>
            </Pulse>
          </Pressable>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t("guidance.entry.title")}. ${t("guidance.entry.body")}`}
        onPress={() =>
          router.push({ pathname: "/incident/[id]/guidance", params: { id: incidentId } })
        }
        className="h-14 flex-row items-center gap-3 rounded-full bg-electric px-5 active:opacity-90 dark:bg-electric-dark"
      >
        <SymbolView
          name={{ ios: "signpost.right.fill", android: "assistant_direction" }}
          size={20}
          tintColor={palette.onElectric}
        />
        <AppText
          weight="bold"
          className="flex-1 text-[17px] text-on-electric dark:text-on-electric-dark"
          style={{ textAlign: "left" }}
        >
          {t("guidance.entry.title")}
        </AppText>
        <ChevronForwardIcon size={18} color={palette.onElectric} rtl={rtl} />
      </Pressable>
    </View>
  );
}
