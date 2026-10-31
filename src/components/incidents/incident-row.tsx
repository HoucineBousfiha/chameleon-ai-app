import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChange } from "@/components/ui/status-change";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import {
  formatDateTime,
  INCIDENT_TYPE_ICONS,
  INCIDENT_TYPE_LABEL_KEYS,
} from "@/lib/incidents/presentation";
import type { IncidentState } from "@/lib/incidents/filter";
import type { IncidentSummary } from "@/lib/incidents/repository";
import { usePalette } from "@/theme/use-palette";

const STATE_LABEL_KEYS = {
  draft: "incident.statusDraft",
  waiting: "incident.statusWaiting",
  ready: "incident.statusReady",
  failed: "incident.statusFailed",
  sent: "incident.statusRequested",
} as const satisfies Record<IncidentState, string>;

/**
 * One incident in a list (design/Home.png). Opens its details. With
 * `state` (the Incidents tab), the pill says where it stands.
 */
export function IncidentRow({
  incident,
  state,
}: {
  incident: IncidentSummary;
  state?: IncidentState;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale, rtl } = useLanguage();

  const title = incident.type
    ? t(INCIDENT_TYPE_LABEL_KEYS[incident.type])
    : t("incident.untitled");
  const icon = incident.type
    ? INCIDENT_TYPE_ICONS[incident.type]
    : incident.videoCount > 0
      ? ({ ios: "video.fill", android: "videocam" } as const)
      : ({ ios: "photo.fill", android: "photo" } as const);
  const subtitle = [incident.city, formatDateTime(incident.occurredAt, locale)]
    .filter(Boolean)
    .join(" · ");
  const status = t(
    STATE_LABEL_KEYS[state ?? (incident.analysisRequestedAt ? "sent" : "draft")],
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}, ${status}`}
      onPress={() => router.push(`/incident/${incident.id}`)}
      className="flex-row items-center gap-3 rounded-[16px] border border-line bg-sheet p-3 active:opacity-80 dark:border-line-dark dark:bg-sheet-dark"
    >
      <View className="h-11 w-11 items-center justify-center rounded-[12px] bg-select dark:bg-select-dark">
        <SymbolView name={icon} size={20} tintColor={palette.electric} />
      </View>

      <View className="flex-1">
        <AppText
          weight="semibold"
          numberOfLines={1}
          className="text-[15px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {title}
        </AppText>
        <AppText
          numberOfLines={1}
          className="mt-0.5 text-[13px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {subtitle}
        </AppText>
      </View>

      <StatusChange value={state ?? null}>
      <View
        className={`rounded-full px-2.5 py-1 ${
          state === "ready"
            ? "bg-select dark:bg-select-dark"
            : "bg-canvas dark:bg-canvas-dark"
        }`}
      >
        <AppText
          weight="semibold"
          className={`text-[12px] ${
            state === "ready"
              ? "text-electric dark:text-electric-dark"
              : state === "failed"
                ? "text-danger dark:text-danger-dark"
                : "text-muted dark:text-muted-dark"
          }`}
        >
          {status}
        </AppText>
      </View>
      </StatusChange>
      <ChevronForwardIcon size={16} color={palette.muted} rtl={rtl} />
    </Pressable>
  );
}

/** IncidentRow's shape while the list loads: same height, tile and pill. */
export function IncidentRowSkeleton() {
  return (
    <View className="flex-row items-center gap-3 rounded-[16px] border border-line bg-sheet p-3 dark:border-line-dark dark:bg-sheet-dark">
      <Skeleton width={44} height={44} radius={12} />
      <View className="flex-1 gap-2">
        <Skeleton width="55%" height={14} radius={7} />
        <Skeleton width="75%" height={11} radius={6} />
      </View>
      <Skeleton width={64} height={22} radius={11} />
    </View>
  );
}
