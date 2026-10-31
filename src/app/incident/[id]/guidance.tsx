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
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  GuidanceSkeleton,
  JurisdictionRow,
  LinkCard,
  NextActionCard,
  StepProgress,
  StepRow,
} from "@/components/guidance/guidance-parts";
import { ReportLink } from "@/components/feedback/report-link";
import { QuietEmergency, SafetyBlock } from "@/components/guidance/safety-block";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { AnalyzingView, type AnalysisStep } from "@/components/report/analyzing-view";
import { CostNote, ReportLanguageProvider, StatusPanel } from "@/components/report/report-parts";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useLanguage } from "@/i18n";
import { guidanceEstimate } from "@/lib/billing/estimate";
import { useGuidance } from "@/lib/guidance/api";
import { planCostInput, useCostLine, usePlanRequest } from "@/lib/guidance/use-paid-guidance";
import type { Safety } from "@/lib/guidance/model";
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
import { offerNotifications, registerForPush } from "@/lib/push/notifications";
import { showToast } from "@/lib/toast";
import { StatusChange } from "@/components/ui/status-change";
import { usePalette } from "@/theme/use-palette";

function Banner({
  tone = "neutral",
  icon,
  text,
  action,
}: {
  tone?: "neutral" | "danger";
  icon: Parameters<typeof SymbolView>[0]["name"];
  text: string;
  action?: { label: string; onPress: () => void; busy?: boolean; note?: string | null };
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
        <View>
          <PrimaryButton label={action.label} onPress={action.onPress} busy={action.busy} />
          {action.note ? <CostNote text={action.note} onPress={explainCredits} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const explainCredits = () => router.push("/credits-info");

export default function GuidanceScreen() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  // "You can leave: we'll notify you" (or how to turn notifications on).
  const readyNotice = useReadyNotice("plan");
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const { palette } = usePalette();
  const { state, refresh } = useGuidance(id);
  const askForPlan = usePlanRequest(id);
  const { state: analysis } = useIncidentAnalysis(id);
  const [requesting, setRequesting] = useState(false);
  const changeCountry = () =>
    router.push({ pathname: "/incident/[id]/jurisdiction", params: { id } });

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
  // What the plan (or a new one) costs, said before the tap.
  const cost = useCostLine((status) => guidanceEstimate(status, id, planCostInput(view)));
  const costNote = cost.text;

  const start = useCallback(
    async (country?: string) => {
      setRequesting(true);
      const outcome = await askForPlan(view, country);
      setRequesting(false);
      // Not paid for, or the person kept their credits: nothing to say.
      if (outcome.result === "stopped") return;
      const result = outcome.result === "ok" ? outcome.value : "failed";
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
    [askForPlan, getToken, language, refresh, t, view],
  );

  // First visit with a report and no plan: prepared by itself only when
  // it's free (the free analysis's incident). Otherwise it costs credits,
  // so the person asks for it, with the cost in front of them.
  const freePlan = !!cost.estimate?.free;
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!view || autoStarted.current || !freePlan) return;
    if (view.status === null && view.reportVersion !== null) {
      autoStarted.current = true;
      queueMicrotask(() => void start());
    }
  }, [freePlan, start, view]);
  const notStarted = !!view && view.status === null && view.reportVersion !== null && !requesting;
  const waitingForCost = notStarted && cost.loading;
  const askFirst = notStarted && !cost.loading && !freePlan;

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

  // What the screen shows, for its transition (null: still loading).
  const phase: string | null =
    state.kind === "loading" || waitingForCost
      ? null
      : state.kind !== "loaded"
        ? state.kind
        : plan
          ? `plan:${plan.version}`
          : view?.reportVersion === null
            ? "no-report"
            : askFirst
              ? "ask"
              : running || requesting || view?.status === null
              ? "preparing"
              : "failed";

  let body: ReactNode = null;
  if (state.kind === "loading" || waitingForCost) {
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
    } else if (askFirst) {
      body = (
        <StatusPanel
          icon={{ ios: "list.bullet.clipboard", android: "checklist" }}
          title={t("guidance.entry.title")}
          body={t("guidance.entry.body")}
          action={{ label: t("guidance.entry.prepare"), onPress: () => void start(), busy: requesting }}
          note={costNote ? { text: costNote, onPress: explainCredits } : null}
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
          note={costNote ? { text: costNote, onPress: explainCredits } : null}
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
    const answered = new Set(view.answers.filter((a) => a.answer.trim()).map((a) => a.questionId));
    const openQuestions = plan.questions.filter((q) => !answered.has(q.id)).length;
    const open = (type: string) =>
      router.push({ pathname: "/incident/[id]/action/[type]", params: { id, type } });
    const reportChanged = view.reportVersion !== null && view.reportVersion > plan.reportVersion;
    const steps = orderedActions(plan).filter((a) => statuses.get(a.type) !== "not_applicable");

    // One thing at a time: where you are, the next step, then the list.
    // Everything else (where it applies, sources, limits) is in "About this plan".
    body = (
      <ReportLanguageProvider value={plan.language}>
        <StatusChange
          value={running ? "running" : failed ? "failed" : reportChanged ? "report-changed" : "none"}
          radius={16}
        >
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
            action={{ label: t("guidance.status.retry"), onPress: () => void start(), busy: requesting, note: costNote }}
          />
        ) : reportChanged ? (
          <Banner
            icon={{ ios: "arrow.triangle.2.circlepath", android: "sync" }}
            text={t("guidance.refresh.reportUpdated")}
            action={{ label: t("guidance.refresh.button"), onPress: () => void start(), busy: requesting, note: costNote }}
          />
        ) : null}
        </StatusChange>

        {/* The country decides the procedures: asked for here when unknown. */}
        {!plan.jurisdiction.country ? <JurisdictionRow view={view} onChange={changeCountry} /> : null}

        {counts.total > 0 ? (
          <StatusChange value={`${counts.done}/${counts.total}`} radius={8}>
            <StepProgress done={counts.done} total={counts.total} />
          </StatusChange>
        ) : null}

        <StatusChange
          value={next ? `${next.type}:${statuses.get(next.type) ?? "not_started"}` : "all-done"}
          radius={20}
        >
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
        </StatusChange>

        {openQuestions > 0 ? (
          <LinkCard
            icon={{ ios: "bubble.left.and.text.bubble.right.fill", android: "quiz" }}
            title={t("guidance.flow.questionsTitle", { count: openQuestions })}
            body={t("guidance.flow.questionsBody")}
            onPress={() => router.push({ pathname: "/incident/[id]/questions", params: { id } })}
          />
        ) : null}

        <AppText
          weight="bold"
          accessibilityRole="header"
          className="mt-7 text-[17px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {t("guidance.flow.allSteps")}
        </AppText>
        <View className="mt-2 overflow-hidden rounded-[16px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
          {steps.map((action, i) => (
            <StepRow
              key={action.type}
              index={i + 1}
              action={action}
              status={statuses.get(action.type) ?? "not_started"}
              isNext={action.type === next?.type}
              last={i === steps.length - 1}
              onPress={() => open(action.type)}
            />
          ))}
        </View>

        <LinkCard
          icon={{ ios: "info.circle", android: "info" }}
          title={t("guidance.flow.about")}
          body={t("guidance.flow.aboutHint")}
          onPress={() => router.push({ pathname: "/incident/[id]/plan-info", params: { id } })}
          quiet
        />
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
        <EvidenceGate incidentId={id}>
          {/* Preparing → plan, or a refreshed plan: a moment shaped like it. */}
          <StatusChange value={phase} placeholder={<GuidanceSkeleton />} radius={16}>
            {body}
          </StatusChange>
        </EvidenceGate>
        {plan ? (
          <ReportLink target="ai_plan" refs={{ incidentId: id, version: String(plan.version) }} />
        ) : null}
        {!safety || safety.level === "none" ? <QuietEmergency /> : null}
      </ScrollView>
    </View>
  );
}
