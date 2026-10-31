import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { PageSection } from "@/components/ui/page-section";
import { Pulse, Skeleton, SkeletonScreen, SkeletonText } from "@/components/ui/skeleton";
import { StatusChange } from "@/components/ui/status-change";
import type { IncidentDetail } from "@/lib/incidents/repository";
import { useIncidentAnalysis } from "@/lib/reports/api";
import { usePalette } from "@/theme/use-palette";

/**
 * The incident's AI report on its details page: the summary and where to go
 * from it (the full report, Next steps, sharing), or how the analysis is
 * going. Only for an incident sent for analysis; the Analyze button covers
 * the rest (never sent, signed out).
 */
export function ReportSection({ incident }: { incident: IncidentDetail }) {
  const { t } = useTranslation();
  const { state } = useIncidentAnalysis(incident.id);
  if (!incident.analysisRequestedAt) return null;
  if (state.kind === "signed-out" || state.kind === "not-sent" || state.kind === "unavailable") {
    return null;
  }

  if (state.kind === "loading") {
    return (
      <PageSection title={t("report.title")}>
        <ReportSectionSkeleton />
      </PageSection>
    );
  }

  const { view } = state;
  const running = (view.status === "queued" || view.status === "processing") && !view.stalled;
  const report = view.report;
  const open = (pathname: "/incident/[id]/report" | "/incident/[id]/guidance" | "/incident/[id]/share") =>
    router.push({ pathname, params: { id: incident.id } });
  const phase = running ? "running" : view.status === "failed" || view.stalled ? "failed" : "idle";

  return (
    <PageSection title={t("report.title")}>
      {/* Preparing → report ready (or failed): a moment shaped like what's coming. */}
      <StatusChange
        value={`${phase}:${report?.version ?? "none"}`}
        radius={16}
        placeholder={report ? <ReportSectionSkeleton /> : undefined}
      >
      <View className="mt-3 gap-3">
        {running || view.status === "failed" || view.stalled ? (
          <StatusRow
            running={running}
            label={running ? t("details.report.running") : t("details.report.failed")}
            onPress={() => open("/incident/[id]/report")}
          />
        ) : null}

        {report ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityHint={t("details.report.read")}
              onPress={() => open("/incident/[id]/report")}
              className="rounded-[16px] border border-line bg-sheet px-4 py-3.5 active:bg-select dark:border-line-dark dark:bg-sheet-dark dark:active:bg-select-dark"
            >
              <AppText
                numberOfLines={4}
                className="text-[15px] leading-[22px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {report.summary}
              </AppText>
            </Pressable>
            <View className="flex-row gap-2">
              <Action
                icon={{ ios: "doc.text.magnifyingglass", android: "description" }}
                label={t("details.report.read")}
                onPress={() => open("/incident/[id]/report")}
              />
              <Action
                icon={{ ios: "signpost.right.fill", android: "assistant_direction" }}
                label={t("details.report.nextSteps")}
                onPress={() => open("/incident/[id]/guidance")}
              />
              <Action
                icon={{ ios: "square.and.arrow.up", android: "share" }}
                label={t("details.report.share")}
                onPress={() => open("/incident/[id]/share")}
              />
            </View>
          </>
        ) : null}
      </View>
      </StatusChange>
    </PageSection>
  );
}

function StatusRow({
  running,
  label,
  onPress,
}: {
  running: boolean;
  label: string;
  onPress: () => void;
}) {
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-[16px] bg-select px-4 py-3.5 active:opacity-80 dark:bg-select-dark"
    >
      <Pulse active={running}>
        <SymbolView
          name={
            running
              ? { ios: "sparkles", android: "auto_awesome" }
              : { ios: "exclamationmark.triangle.fill", android: "warning" }
          }
          size={18}
          tintColor={running ? palette.electric : palette.danger}
        />
      </Pulse>
      <AppText
        weight="semibold"
        className="flex-1 text-[15px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left" }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function Action({
  icon,
  label,
  onPress,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
}) {
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="flex-1 items-center gap-1.5 rounded-[14px] border border-line bg-sheet px-2 py-3 active:bg-select dark:border-line-dark dark:bg-sheet-dark dark:active:bg-select-dark"
    >
      <SymbolView name={icon} size={20} tintColor={palette.electric} />
      <AppText
        weight="semibold"
        numberOfLines={1}
        className="text-[13px] text-ink dark:text-ink-dark"
      >
        {label}
      </AppText>
    </Pressable>
  );
}

/** Same layout as the loaded section: summary card, then three actions. */
export function ReportSectionSkeleton() {
  return (
    <SkeletonScreen>
      <View className="mt-3 gap-3">
        <View className="rounded-[16px] border border-line px-4 py-3.5 dark:border-line-dark">
          <SkeletonText lines={3} lineHeight={15} />
        </View>
        <View className="flex-row gap-2">
          {[0, 1, 2].map((i) => (
            <View key={i} className="flex-1">
              <Skeleton height={64} radius={14} />
            </View>
          ))}
        </View>
      </View>
    </SkeletonScreen>
  );
}
