// Next steps (Step 6): what to do now, from the incident's report. Safety
// comes first and never waits: it's decided on this device from the
// report's own words. Then where the guidance applies, the one action to
// do next, a few questions when an answer would change the plan, progress
// in the app, and the rest of the plan by priority. Opened from the report
// ("What to do next"); the first visit prepares the plan.
import { useAuth } from "@clerk/expo";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ActionRow,
  GuidanceSkeleton,
  NextActionCard,
  ProgressOverview,
  QuestionsCard,
} from "@/components/guidance/guidance-parts";
import { ReportLink } from "@/components/feedback/report-link";
import { QuietEmergency, SafetyBlock } from "@/components/guidance/safety-block";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { AnalyzingView, type AnalysisStep } from "@/components/report/analyzing-view";
import {
  ContentText,
  ReportLanguageProvider,
  StatusPanel,
} from "@/components/report/report-parts";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { PageSection } from "@/components/ui/page-section";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useLanguage } from "@/i18n";
import { requestPlan, saveGuidanceAnswers, useGuidance } from "@/lib/guidance/api";
import {
  PRIORITIES,
  type GuidanceView,
  type Priority,
  type Safety,
} from "@/lib/guidance/model";
import {
  actionStatuses,
  nextAction,
  orderedActions,
  progressCounts,
} from "@/lib/guidance/progress";
import { assessSafety, mergeSafety } from "@/lib/guidance/safety";
import { goBack } from "@/lib/navigation";
import { useReadyNotice } from "@/lib/push/use-ready-notice";
import { useIncidentAnalysis } from "@/lib/reports/api";
import { countryName, flagOf } from "@/lib/region/country-names";
import { offerNotifications, registerForPush } from "@/lib/push/notifications";
import { showToast } from "@/lib/toast";
import { usePalette } from "@/theme/use-palette";

function JurisdictionRow({
  view,
  onChange,
}: {
  view: GuidanceView;
  onChange: () => void;
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { palette } = usePalette();
  const j = view.plan?.jurisdiction;
  if (!j) return null;

  if (!j.country) {
    return (
      <View className="mt-4 gap-2 rounded-[16px] border border-line bg-sheet px-4 py-3.5 dark:border-line-dark dark:bg-sheet-dark">
        <View className="flex-row items-center gap-2">
          <SymbolView name={{ ios: "globe", android: "public" }} size={18} tintColor={palette.electric} />
          <AppText weight="semibold" className="flex-1 text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {t("guidance.jurisdiction.unknownTitle")}
          </AppText>
        </View>
        <AppText className="text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {t("guidance.jurisdiction.unknownBody")}
        </AppText>
        <PrimaryButton label={t("guidance.jurisdiction.choose")} onPress={onChange} />
      </View>
    );
  }

  const basis =
    j.basis === "person_confirmed"
      ? t("guidance.jurisdiction.basis.person_confirmed")
      : j.uncertain
        ? t("guidance.jurisdiction.basis.uncertain")
        : t("guidance.jurisdiction.basis.incident_region");
  return (
    <View className="mt-3 flex-row items-center gap-3">
      <AppText className="text-[20px]">{flagOf(j.country)}</AppText>
      <View className="flex-1">
        <AppText weight="semibold" className="text-[14px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
          {t("guidance.jurisdiction.label", { country: countryName(j.country, language) })}
        </AppText>
        <AppText className="text-[12px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {basis}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t("guidance.jurisdiction.change")}, ${t("guidance.jurisdiction.pickerTitle")}`}
        hitSlop={8}
        onPress={onChange}
        className="rounded-full px-3 py-1.5 active:bg-select dark:active:bg-select-dark"
      >
        <AppText weight="semibold" className="text-[14px] text-electric dark:text-electric-dark">
          {t("guidance.jurisdiction.change")}
        </AppText>
      </Pressable>
    </View>
  );
}

function Banner({
  tone = "neutral",
  icon,
  text,
  action,
}: {
  tone?: "neutral" | "danger";
  icon: Parameters<typeof SymbolView>[0]["name"];
  text: string;
  action?: { label: string; onPress: () => void; busy?: boolean };
}) {
  const { palette } = usePalette();
  return (
    <View className="mt-3 gap-3 rounded-[16px] border border-line bg-sheet px-4 py-3.5 dark:border-line-dark dark:bg-sheet-dark">
      <View className="flex-row items-start gap-3">
        <SymbolView name={icon} size={18} tintColor={tone === "danger" ? palette.danger : palette.electric} />
        <AppText className="flex-1 text-[14px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
          {text}
        </AppText>
      </View>
      {action ? (
        <PrimaryButton label={action.label} onPress={action.onPress} busy={action.busy} />
      ) : null}
    </View>
  );
}

export default function GuidanceScreen() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  // "You can leave: we'll notify you" (or how to turn notifications on).
  const readyNotice = useReadyNotice("plan");
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const { palette } = usePalette();
  const { state, refresh, update } = useGuidance(id);
  const { state: analysis } = useIncidentAnalysis(id);
  const [requesting, setRequesting] = useState(false);
  const [savingAnswers, setSavingAnswers] = useState(false);
  const [typed, setTyped] = useState<{ version: number; values: Record<string, string> } | null>(null);

  // Back from an action, a document or the country picker: fresh state.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      refresh();
    }, [refresh]),
  );

  const report = analysis.kind === "loaded" ? analysis.view.report : null;
  const view = state.kind === "loaded" ? state.view : null;

  const start = useCallback(
    async (country?: string) => {
      setRequesting(true);
      const result = await requestPlan(() => getToken(), id, language, country);
      setRequesting(false);
      if (result === "requested") {
        showToast(t("toast.planRequested"));
        refresh();
        void offerNotifications(t, () => {
          void registerForPush(() => getToken(), language).then(
            (token) => token && showToast(t("toast.notificationsOn")),
          );
        });
      } else if (result === "failed") {
        showToast(t("guidance.status.failure.queue_unavailable"), "error");
      }
    },
    [getToken, id, language, refresh, t],
  );

  // First visit with a report and no plan: prepare it once, by itself.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!view || autoStarted.current) return;
    if (view.status === null && view.reportVersion !== null) {
      autoStarted.current = true;
      queueMicrotask(() => void start());
    }
  }, [start, view]);

  // Safety from the report on this device, plus what the plan found.
  let safety: Safety | null = report ? assessSafety(report) : null;
  if (view?.plan) {
    safety = safety
      ? mergeSafety(safety, view.plan.safety.signals)
      : view.plan.safety;
  }

  const running =
    !!view && (view.status === "queued" || view.status === "processing") && !view.stalled;
  const failed = !!view && (view.status === "failed" || view.stalled);
  const plan = view?.plan ?? null;

  let body: ReactNode = null;
  if (state.kind === "loading") {
    body = <GuidanceSkeleton />;
  } else if (state.kind === "signed-out") {
    body = (
      <StatusPanel
        icon={{ ios: "person.crop.circle", android: "account_circle" }}
        title={t("guidance.status.signedOutTitle")}
        body={t("guidance.status.signedOutBody")}
        action={{ label: t("guidance.status.signIn"), onPress: () => router.push("/sign-in") }}
      />
    );
  } else if (state.kind === "not-sent") {
    body = (
      <StatusPanel
        icon={{ ios: "sparkles", android: "auto_awesome" }}
        title={t("guidance.status.notSentTitle")}
        body={t("guidance.status.notSentBody")}
      />
    );
  } else if (state.kind === "unavailable") {
    body = (
      <StatusPanel
        icon={{ ios: "wifi.exclamationmark", android: "wifi_off" }}
        title={t("guidance.status.unavailableTitle")}
        body={t("guidance.status.unavailableBody")}
        action={{ label: t("guidance.status.retry"), onPress: refresh }}
      />
    );
  } else if (view && !plan) {
    if (view.reportVersion === null) {
      body = (
        <StatusPanel
          icon={{ ios: "doc.text.magnifyingglass", android: "plagiarism" }}
          title={t("guidance.status.noReportTitle")}
          body={t("guidance.status.noReportBody")}
        />
      );
    } else if (running || requesting || view.status === null) {
      const stage = view.stage ?? "sources";
      const steps: AnalysisStep[] = (["safety", "sources", "plan"] as const).map((key) => ({
        key,
        label: t(`guidance.preparing.steps.${key}`),
        state:
          key === "safety"
            ? "done"
            : key === stage
              ? "active"
              : key === "plan" || !running
                ? "pending"
                : "done",
      }));
      body = (
        <AnalyzingView
          title={t("guidance.title")}
          subtitle={t("guidance.entry.body")}
          steps={steps}
          note={readyNotice.text}
          noteAction={readyNotice.action}
        />
      );
    } else {
      body = (
        <StatusPanel
          icon={{ ios: "exclamationmark.triangle", android: "warning" }}
          tone="danger"
          title={t("guidance.status.failedTitle")}
          detail={t(`guidance.status.failure.${view.failure ?? "unknown"}`)}
          body={t("guidance.status.failedBody")}
          action={{ label: t("guidance.status.retry"), onPress: () => void start(), disabled: requesting }}
        />
      );
    }
  } else if (view && plan) {
    const statuses = actionStatuses({
      plan,
      progress: view.progress,
      documents: view.documents,
      answers: view.answers,
    });
    const next = nextAction(plan, statuses);
    const counts = progressCounts(statuses);
    const saved = Object.fromEntries(view.answers.map((a) => [a.questionId, a.answer]));
    const drafts = typed?.version === plan.version ? typed.values : saved;
    const changedAnswers = plan.questions.some(
      (q) => (drafts[q.id] ?? "").trim() !== (saved[q.id] ?? ""),
    );
    const open = (type: string) =>
      router.push({ pathname: "/incident/[id]/action/[type]", params: { id, type } });

    const saveAnswers = async (thenRefresh: boolean) => {
      setSavingAnswers(true);
      const answers = await saveGuidanceAnswers(
        () => getToken(),
        id,
        plan.version,
        plan.questions.map((q) => ({ questionId: q.id, answer: drafts[q.id] ?? "" })),
      );
      setSavingAnswers(false);
      if (!answers) {
        showToast(t("guidance.questions.failed"), "error");
        return;
      }
      update((v) => ({ ...v, answers }));
      setTyped(null);
      if (thenRefresh) await start();
      else showToast(t("toast.answersSaved"));
    };

    const remaining = orderedActions(plan).filter((a) => {
      const s = statuses.get(a.type);
      return s !== "completed" && s !== "not_applicable" && a.type !== next?.type;
    });
    const finished = orderedActions(plan).filter((a) => {
      const s = statuses.get(a.type);
      return s === "completed" || s === "not_applicable";
    });
    const groups = PRIORITIES.map((priority: Priority) => ({
      priority,
      actions: remaining.filter((a) => a.priority === priority),
    })).filter((g) => g.actions.length > 0);
    const reportChanged = view.reportVersion !== null && view.reportVersion > plan.reportVersion;

    body = (
      <ReportLanguageProvider value={plan.language}>
        {running ? (
          <StatusPanel
            icon={{ ios: "sparkles", android: "auto_awesome" }}
            busy
            title={t("toast.planRequested")}
            body={readyNotice.text}
            action={readyNotice.action}
          />
        ) : failed ? (
          <Banner
            tone="danger"
            icon={{ ios: "exclamationmark.triangle", android: "warning" }}
            text={`${t("guidance.status.failedTitle")}. ${t("guidance.status.keptPrevious")}`}
            action={{ label: t("guidance.status.retry"), onPress: () => void start(), busy: requesting }}
          />
        ) : reportChanged ? (
          <Banner
            icon={{ ios: "arrow.triangle.2.circlepath", android: "sync" }}
            text={t("guidance.refresh.reportUpdated")}
            action={{ label: t("guidance.refresh.button"), onPress: () => void start(), busy: requesting }}
          />
        ) : null}

        <JurisdictionRow
          view={view}
          onChange={() =>
            router.push({
              pathname: "/incident/[id]/jurisdiction",
              params: { id, ...(plan.jurisdiction.country ? { current: plan.jurisdiction.country } : {}) },
            })
          }
        />

        <ContentText className="mt-4 text-[16px] leading-[24px] text-ink dark:text-ink-dark" selectable>
          {plan.overview}
        </ContentText>

        {next ? (
          <NextActionCard
            action={next}
            status={statuses.get(next.type) ?? "not_started"}
            onPress={() => open(next.type)}
          />
        ) : (
          <View className="mt-4 items-center gap-2 rounded-[20px] border border-success bg-success-soft px-5 py-5 dark:border-success-dark dark:bg-success-soft-dark">
            <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={28} tintColor={palette.success} />
            <AppText weight="semibold" className="text-center text-[16px] text-success dark:text-success-dark">
              {t("guidance.next.allDoneTitle")}
            </AppText>
            <AppText className="text-center text-[14px] leading-[20px] text-ink dark:text-ink-dark">
              {t("guidance.next.allDoneBody")}
            </AppText>
          </View>
        )}

        {counts.total > 0 ? <ProgressOverview done={counts.done} total={counts.total} /> : null}

        {plan.questions.length > 0 ? (
          <PageSection title={t("guidance.questions.title")} note={t("guidance.questions.note")}>
            <View className="mt-2 gap-3">
              <QuestionsCard
                questions={plan.questions}
                values={drafts}
                onChange={(qid, value) =>
                  setTyped({ version: plan.version, values: { ...drafts, [qid]: value } })
                }
              />
              {changedAnswers ? (
                <View className="gap-2">
                  <PrimaryButton
                    label={t("guidance.questions.saveAndUpdate")}
                    onPress={() => void saveAnswers(true)}
                    busy={savingAnswers || requesting}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={savingAnswers}
                    onPress={() => void saveAnswers(false)}
                    className="h-11 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
                  >
                    <AppText weight="semibold" className="text-[15px] text-electric dark:text-electric-dark">
                      {t("guidance.questions.save")}
                    </AppText>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </PageSection>
        ) : null}

        {groups.map((group) => (
          <PageSection key={group.priority} title={t(`guidance.groups.${group.priority}`)}>
            <View className="mt-2 gap-2">
              {group.actions.map((action) => (
                <ActionRow
                  key={action.type}
                  action={action}
                  status={statuses.get(action.type) ?? "not_started"}
                  onPress={() => open(action.type)}
                />
              ))}
            </View>
          </PageSection>
        ))}

        {finished.length > 0 ? (
          <PageSection title={t("guidance.groups.done")}>
            <View className="mt-2 gap-2">
              {finished.map((action) => (
                <ActionRow
                  key={action.type}
                  action={action}
                  status={statuses.get(action.type) ?? "completed"}
                  onPress={() => open(action.type)}
                />
              ))}
            </View>
          </PageSection>
        ) : null}

        {plan.coverage === "general" || plan.limitations.length > 0 ? (
          <PageSection title={t("guidance.limitations")}>
            <View className="mt-2 gap-2">
              {plan.coverage === "general" ? (
                <AppText className="text-[14px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                  {plan.jurisdiction.country
                    ? t("guidance.coverage.general")
                    : t("guidance.coverage.unknownCountry")}
                </AppText>
              ) : null}
              {plan.limitations.map((l, i) => (
                <ContentText key={i} className="text-[14px] leading-[20px] text-muted dark:text-muted-dark">
                  {`• ${l}`}
                </ContentText>
              ))}
            </View>
          </PageSection>
        ) : null}

        <AppText className="mt-8 text-center text-[12px] leading-[18px] text-muted dark:text-muted-dark">
          {t("guidance.disclaimer")}
        </AppText>
      </ReportLanguageProvider>
    );
  }

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("guidance.title")} onBack={goBack} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 + insets.bottom }}
      >
        {/* Outside the evidence lock: help never waits for Face ID. */}
        {safety ? <SafetyBlock safety={safety} /> : null}
        <EvidenceGate incidentId={id}>{body}</EvidenceGate>
        {plan ? (
          <ReportLink target="ai_plan" refs={{ incidentId: id, version: String(plan.version) }} />
        ) : null}
        {!safety || safety.level === "none" ? <QuietEmergency /> : null}
      </ScrollView>
    </View>
  );
}
