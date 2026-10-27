import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";
import type { IncidentSummary } from "@/lib/incidents/repository";
import { usePalette } from "@/theme/use-palette";

/** One incident in a list (design/Home.png): kind icon, title, date, evidence, status. */
export function IncidentRow({ incident }: { incident: IncidentSummary }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();

  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(incident.occurredAt));

  const isVideo = incident.videoCount > 0;

  return (
    <View className="flex-row items-center gap-3 rounded-[16px] border border-line bg-sheet p-3 dark:border-line-dark dark:bg-sheet-dark">
      <View className="h-11 w-11 items-center justify-center rounded-[12px] bg-select dark:bg-select-dark">
        <SymbolView
          name={
            isVideo
              ? { ios: "video.fill", android: "videocam" }
              : { ios: "photo.fill", android: "photo" }
          }
          size={20}
          tintColor={palette.electric}
        />
      </View>

      <View className="flex-1">
        <AppText
          weight="semibold"
          numberOfLines={1}
          className="text-[15px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {incident.title ?? t("incident.untitled")}
        </AppText>
        <AppText
          numberOfLines={1}
          className="mt-0.5 text-[13px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {[
            date,
            incident.videoCount > 0
              ? t("incident.videos", { count: incident.videoCount })
              : null,
            incident.photoCount > 0
              ? t("incident.photos", { count: incident.photoCount })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </AppText>
      </View>

      <View className="rounded-full bg-canvas px-2.5 py-1 dark:bg-canvas-dark">
        <AppText
          weight="semibold"
          className="text-[12px] text-muted dark:text-muted-dark"
        >
          {t("incident.statusDraft")}
        </AppText>
      </View>
    </View>
  );
}
