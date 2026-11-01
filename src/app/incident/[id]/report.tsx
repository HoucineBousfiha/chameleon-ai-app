// The AI report (Step 5) and the analysis leading to it. With `send=1`
// (from "Analyze with AI") it uploads the evidence and queues the analysis
// right away, showing each step (design/ai-analyse-screen-ui.png); then it
// polls the server until the report is ready
// (design/AI-report-enhaced-version.png). Originals are opened from this
// device. "Update report" (sticky at the bottom) saves the answers to the
// follow-up questions, then runs the analysis again. "What to do next"
// opens the separate guidance (Steps 6–7); the report itself holds none.
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "@clerk/expo";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ReportLink } from "@/components/feedback/report-link";
import { ScreenHeader } from "@/components/navigation/screen-header";
import {
  AnalyzingView,
  type AnalysisStep,
} from "@/components/report/analyzing-view";
import { SafetyBlock } from "@/components/guidance/safety-block";
import { ReportActionBar } from "@/components/report/report-action-bar";
import { ReportBody } from "@/components/report/report-body";
import { ReportSkeleton } from "@/components/report/report-skeleton";
import { StatusChange } from "@/components/ui/status-change";
import { StatusPanel } from "@/components/report/report-parts";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { KeyboardAwareScrollView } from "@/components/ui/keyboard-aware";
import { KeyboardStickyFooter } from "@/components/ui/keyboard-sticky-footer";
import { useLanguage } from "@/i18n";
import { useGetToken } from "@/lib/auth/use-get-token";
import { useBilling } from "@/lib/billing/api";
import { reportEstimate } from "@/lib/billing/estimate";
import { useBillingFormat } from "@/lib/billing/format";
import { assessSafety } from "@/lib/guidance/safety";
import { sentInputs, type AnalysisProgress } from "@/lib/incidents/analysis";
import { inputChanges, inputsOf } from "@/lib/incidents/analysis-inputs";
import { useIncident } from "@/lib/incidents/repository";
import {
  cancelPending,
  usePendingAnalysis,
} from "@/lib/incidents/analysis-queue";
import { useSendAnalysis } from "@/lib/incidents/use-send-analysis";
import { goBack } from "@/lib/navigation";
import { useReadyNotice } from "@/lib/push/use-ready-notice";
import { saveAnswers, useIncidentAnalysis } from "@/lib/reports/api";
import type { FollowUpAnswer } from "@/lib/reports/model";
import { offerNotifications, registerForPush } from "@/lib/push/notifications";
import { showToast } from "@/lib/toast";

type Stage = "upload" | "verify" | "analyze";

const answersByQuestion = (answers: FollowUpAnswer[]) =>
  Object.fromEntries(answers.map((a) => [a.questionId, a.answer]));
const ORDER: Stage[] = ["upload", "verify", "analyze"];

function stageOf(progress: AnalysisProgress | null): Stage {
  if (
    !progress ||
    progress.phase === "preparing" ||
    progress.phase === "uploading"
  ) {
    return "upload";
  }
  return progress.phase === "verifying" ? "verify" : "analyze";
}

export default function IncidentReportScreen() {
  const { t } = useTranslation();
  const { locale, language } = useLanguage();
  // "You can leave: we'll notify you" (or how to turn notifications on).
  const readyNotice = useReadyNotice("report");
  const { id, send: sendParam } = useLocalSearchParams<{
    id: string;
    send?: string;
  }>();
  const { incident } = useIncident(id);
  const { state, refresh } = useIncidentAnalysis(id);
  const { send, busy, progress } = useSendAnalysis();
  const pending = usePendingAnalysis(id);
  const [awaitingVersion, setAwaitingVersion] = useState<number | null>(null);
  const insets = useSafeAreaInsets();
  const { getToken, isSignedIn } = useAuth();
  const stableToken = useGetToken();
  // What "Update report" costs, said before the tap.
  const billing = useBilling(stableToken, !!isSignedIn);
  const billingStatus = billing.state.kind === "loaded" ? billing.state.status : null;
  const format = useBillingFormat();
  const [savingAnswers, setSavingAnswers] = useState(false);
  // Answers being typed, for one report version (a new version starts from
  // what was saved with it).
  const [typed, setTyped] = useState<{
    version: number;
    values: Record<string, string>;
  } | null>(null);

  // First send, retry or update: uploads what's missing, then queues.
  // With a report on screen, a new run is an update (priced as one).
  const hasReportNow = state.kind === "loaded" && !!state.view.report;
  const resend = useCallback(
    async (successMessage?: string) => {
      if (!incident) return;
      const { result, version } = await send(incident, successMessage, {
        kind: hasReportNow ? "update" : "analysis",
      });
      if (result === "requested" || result === "queued") {
        // Something to wait for: the moment notifications are worth it.
        void offerNotifications(t, () => {
          void registerForPush(() => getToken(), language).then(
            (token) => token && showToast(t("toast.notificationsOn")),
          );
        });
      }
      if (result === "requested") {
        // Keep showing the analysis until the server reports this run:
        // what's on screen was fetched before the upload, and would flash.
        setAwaitingVersion(version);
        refresh();
      }
      if (result === "signed-out") router.push("/sign-in");
    },
    [getToken, hasReportNow, incident, language, refresh, send, t],
  );

  // Opened from "Analyze with AI": start once, and drop the flag so going
  // back and forth doesn't send again. No cleanup cancels it: dropping the
  // flag re-runs this effect, and a cleanup here used to cancel the send
  // it had just scheduled (leaving "Not sent yet" and a second tap).
  const autoSent = useRef(false);
  useEffect(() => {
    if (sendParam !== "1" || autoSent.current || !incident) return;
    autoSent.current = true;
    router.setParams({ send: undefined });
    queueMicrotask(() => void resend());
  }, [incident, resend, sendParam]);

  const steps = (current: Stage, detail?: string | null): AnalysisStep[] =>
    ORDER.map((stage) => {
      const position = ORDER.indexOf(stage) - ORDER.indexOf(current);
      return {
        key: stage,
        label: t(`report.analyzing.steps.${stage}`),
        state: position < 0 ? "done" : position === 0 ? "active" : "pending",
        detail: position === 0 ? detail : null,
      };
    });

  const retry = (label: string) =>
    incident
      ? { label, onPress: () => void resend(), disabled: busy }
      : undefined;
  // A retry is charged again (a failed run gave its credits back): its
  // cost is said under the button, like "Analyze with AI".
  const retryEstimate =
    billingStatus && incident
      ? reportEstimate(
          billingStatus,
          [...incident.media, ...(incident.voiceNote ? [incident.voiceNote] : [])],
          state.kind === "loaded" && state.view.report ? "update" : "analysis",
        )
      : null;
  const retryNote = retryEstimate
    ? {
        text: retryEstimate.free
          ? t("billing.cost.free")
          : t("billing.cost.uses", {
              cost: format.count(retryEstimate.cost),
              available: format.count(billingStatus!.credits.available),
            }),
        onPress: () => router.push("/credits-info"),
      }
    : null;

  // Queued (no connection, or waiting for Wi-Fi): said plainly, with a way
  // to send it on mobile data now, or to cancel.
  const queuedPanel =
    pending && !busy ? (
      <View>
        <StatusPanel
          icon={
            pending.reason === "offline"
              ? { ios: "wifi.slash", android: "wifi_off" }
              : { ios: "wifi", android: "wifi" }
          }
          busy
          title={
            pending.reason === "offline"
              ? t("report.queued.offlineTitle")
              : t("report.queued.wifiTitle")
          }
          body={t("report.queued.body")}
          action={
            pending.reason === "wifi" && incident
              ? {
                  label: t("report.queued.sendNow"),
                  onPress: () =>
                    void send(incident, undefined, {
                      ignoreWifi: true,
                      kind: hasReportNow ? "update" : "analysis",
                    }).then(({ result, version }) => {
                      if (result === "requested") {
                        setAwaitingVersion(version);
                        refresh();
                      }
                    }),
                }
              : undefined
          }
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => void cancelPending(id)}
          className="mt-2 h-11 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
        >
          <AppText weight="semibold" className="text-[15px] text-muted dark:text-muted-dark">
            {t("report.queued.cancel")}
          </AppText>
        </Pressable>
      </View>
    ) : null;

  let content: ReactNode = null;
  let footer: ReactNode = null;
  let updateAction:
    | { summary: string; cost?: string; onPress: () => void; busy: boolean }
    | undefined;
  // What "Update report" would add (shown above it), when there's anything.
  let updateSummary = "";
  // Share once there's a report to share (and the draft is on this device).
  const shareable =
    !busy && !!incident && state.kind === "loaded" && !!state.view.report;
  let analyzing = false;
  // The banner above the report (updating, failed…), for its transition.
  let bannerKey = "none";
  // Just queued, and the screen hasn't heard back about that run yet.
  const awaiting =
    awaitingVersion !== null &&
    state.kind !== "signed-out" &&
    !(state.kind === "loaded" && state.view.version >= awaitingVersion);
  const hasReport = state.kind === "loaded" && !!state.view.report;
  if (busy || (awaiting && !hasReport)) {
    analyzing = true;
    const stage = busy ? stageOf(progress) : "analyze";
    const detail =
      stage === "upload" && progress && progress.filesTotal > 0
        ? t("report.analyzing.uploadDetail", {
            done: Math.min(progress.filesDone + 1, progress.filesTotal),
            total: progress.filesTotal,
            percent: new Intl.NumberFormat(locale, {
              style: "percent",
              maximumFractionDigits: 0,
            }).format(progress.fraction),
          })
        : null;
    content = (
      <AnalyzingView
        steps={steps(stage, busy ? detail : t("report.analyzing.queued"))}
      />
    );
  } else if (
    queuedPanel &&
    (state.kind === "loading" ||
      state.kind === "unavailable" ||
      state.kind === "not-sent" ||
      (state.kind === "loaded" && !state.view.report))
  ) {
    content = queuedPanel;
  } else if (state.kind === "loading") {
    content = <ReportSkeleton />;
  } else if (state.kind === "signed-out") {
    content = (
      <StatusPanel
        icon={{ ios: "person.crop.circle", android: "account_circle" }}
        title={t("report.status.signedOutTitle")}
        body={t("report.status.signedOutBody")}
        action={{
          label: t("report.status.signIn"),
          onPress: () =>
            router.push({ pathname: "/sign-in", params: { reason: "report" } }),
        }}
      />
    );
  } else if (state.kind === "unavailable") {
    content = (
      <StatusPanel
        icon={{ ios: "wifi.exclamationmark", android: "wifi_off" }}
        title={t("report.status.unavailableTitle")}
        body={t("report.status.unavailableBody")}
        action={{ label: t("report.status.retry"), onPress: refresh }}
      />
    );
  } else if (state.kind === "not-sent") {
    content = (
      <StatusPanel
        icon={{ ios: "icloud.and.arrow.up", android: "cloud_upload" }}
        title={t("report.status.notSentTitle")}
        body={t("report.status.notSentBody")}
        action={retry(t("report.status.send"))}
        note={retryNote}
      />
    );
  } else {
    const { view } = state;
    const running =
      ((view.status === "queued" || view.status === "processing") &&
        !view.stalled) ||
      awaiting;
    const failed = view.status === "failed" || view.stalled;

    if (running && !view.report) {
      analyzing = true;
      content = (
        <AnalyzingView
          steps={steps(
            "analyze",
            view.status === "queued" ? t("report.analyzing.queued") : null,
          )}
          note={readyNotice.text}
          noteAction={readyNotice.action}
        />
      );
    } else {
      let banner: ReactNode = null;
      bannerKey = running ? "updating" : failed ? "failed" : !view.report ? "not-sent" : "none";
      if (running) {
        banner = (
          <StatusPanel
            icon={{ ios: "sparkles", android: "auto_awesome" }}
            busy
            title={t("report.status.updating")}
            body={readyNotice.text}
            action={readyNotice.action}
          />
        );
      } else if (failed && view.failure === "not_an_incident") {
        // The screening turned it away: sending the same files again would
        // too, so the way forward is better evidence (nothing was charged).
        banner = (
          <StatusPanel
            icon={{ ios: "questionmark.circle", android: "help" }}
            title={t("report.status.notIncidentTitle")}
            body={t("report.status.notIncidentBody")}
            action={{
              label: t("report.status.addEvidence"),
              onPress: () =>
                router.push({ pathname: "/record", params: { incidentId: id } }),
            }}
          />
        );
      } else if (failed) {
        banner = (
          <StatusPanel
            icon={{ ios: "exclamationmark.triangle", android: "warning" }}
            tone="danger"
            title={t("report.status.failedTitle")}
            detail={t(`report.status.failure.${view.failure ?? "unknown"}`)}
            body={t("report.status.failedBody")}
            action={retry(t("report.status.retry"))}
            note={retryNote}
          />
        );
      } else if (!view.report) {
        // Files uploaded, but the analysis was never queued.
        banner = (
          <StatusPanel
            icon={{ ios: "icloud.and.arrow.up", android: "cloud_upload" }}
            title={t("report.status.notSentTitle")}
            body={t("report.status.notSentBody")}
            action={retry(t("report.status.send"))}
            note={retryNote}
          />
        );
      }

      const report = view.report;
      const saved = answersByQuestion(view.answers);
      const drafts =
        report && typed?.version === report.version ? typed.values : saved;

      // "Update report" only when there's something new for the AI: answers
      // to its questions, evidence added or removed, details edited.
      const answered = report
        ? report.followUpQuestions.filter((q) => (drafts[q.id] ?? "").trim()).length
        : 0;
      const answersChanged =
        !!report &&
        report.followUpQuestions.some(
          (q) => (drafts[q.id] ?? "").trim() !== (saved[q.id] ?? ""),
        );
      const changes =
        report && incident
          ? inputChanges(
              sentInputs(incident.id),
              inputsOf(incident),
              report.evidence.map((e) => e.evidenceId),
            )
          : null;
      const whatChanged = [
        answered > 0 || answersChanged ? t("report.changes.answers", { count: answered }) : null,
        changes && changes.added > 0 ? t("report.changes.added", { count: changes.added }) : null,
        changes && changes.removed > 0 ? t("report.changes.removed", { count: changes.removed }) : null,
        changes?.detailsEdited ? t("report.changes.details") : null,
      ].filter((x): x is string => x !== null);
      updateSummary = whatChanged.join(" · ");

      if (report && !running && !failed && incident && whatChanged.length > 0) {
        const update = async () => {
          // Answers first, as the person's own information; then the run.
          const changed = report.followUpQuestions.some(
            (q) => (drafts[q.id] ?? "").trim() !== (saved[q.id] ?? ""),
          );
          if (changed) {
            setSavingAnswers(true);
            const result = await saveAnswers(
              () => getToken(),
              incident.id,
              report.version,
              report.followUpQuestions.map((q) => ({
                questionId: q.id,
                answer: drafts[q.id] ?? "",
              })),
            );
            setSavingAnswers(false);
            if (!result) {
              showToast(t("report.questions.saveFailed"), "error");
              return;
            }
          }
          await resend(t("toast.reportUpdating"));
        };
        updateAction = {
          summary: t("report.changes.title", { changes: updateSummary }),
          // The update reads all the evidence again: priced like the report.
          cost:
            billingStatus && incident
              ? t("billing.cost.short", {
                  cost: format.count(
                    reportEstimate(
                      billingStatus,
                      [...incident.media, ...(incident.voiceNote ? [incident.voiceNote] : [])],
                      "update",
                    ).cost,
                  ),
                })
              : undefined,
          onPress: () => void update(),
          busy: busy || savingAnswers,
        };
      }

      // Always in reach while reading: what to do next, and the update
      // strip above it when something changed.
      if (report && !running) {
        footer = <ReportActionBar incidentId={id} update={updateAction} />;
      }

      // Danger signs in the report put the safety check and the emergency
      // numbers first, before anything else (same rules as Next steps).
      const safety = report ? assessSafety(report) : null;
      content = (
        <>
          {safety && safety.level !== "none" ? (
            <SafetyBlock safety={safety} screen="report" />
          ) : null}
          <StatusChange value={queuedPanel ? "queued" : bannerKey} radius={16}>
            {queuedPanel ?? banner}
          </StatusChange>
          {report ? (
            <>
              <ReportBody
                incident={incident}
                report={report}
                drafts={drafts}
                onDraftChange={(questionId, answer) =>
                  setTyped({
                    version: report.version,
                    values: { ...drafts, [questionId]: answer },
                  })
                }
              />
              <AppText className="mt-8 text-center text-[12px] leading-[18px] text-muted dark:text-muted-dark">
                {t("report.disclaimer")}
              </AppText>
              <ReportLink
                target="ai_report"
                refs={{ incidentId: id, version: String(report.version) }}
              />
              {updateAction || running || failed ? null : (
                // Nothing new to analyse: say how to get an updated report.
                <AppText className="mt-2 text-center text-[12px] leading-[18px] text-muted dark:text-muted-dark">
                  {t("report.updateNone")}
                </AppText>
              )}
            </>
          ) : null}
        </>
      );
    }
  }

  const phase: string | null = analyzing
    ? "analyzing"
    : state.kind === "loaded"
      ? state.view.report
        ? `report:${state.view.report.version}`
        : `status:${state.view.status}`
      : state.kind === "loading"
        ? content === queuedPanel && queuedPanel
          ? "queued"
          : null
        : state.kind;

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader
        title={analyzing ? "" : t("report.title")}
        onBack={goBack}
        action={
          shareable
            ? {
                icon: { ios: "square.and.arrow.up", android: "share" },
                label: t("report.share.button"),
                onPress: () =>
                  router.push({
                    pathname: "/incident/[id]/share",
                    params: { id },
                  }),
              }
            : undefined
        }
      />
      <EvidenceGate incidentId={id}>
        <KeyboardAwareScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="interactive"
          contentContainerStyle={{
            paddingHorizontal: 16,
            // Room for the sticky button when it's there.
            paddingBottom: footer ? (updateAction ? 170 : 110) + insets.bottom : 48,
          }}
        >
          {/* Preparing → report (or a status): a moment shaped like the report. */}
          <StatusChange value={phase} placeholder={<ReportSkeleton />} radius={16}>
            {content}
          </StatusChange>
        </KeyboardAwareScrollView>
        {footer ? <KeyboardStickyFooter>{footer}</KeyboardStickyFooter> : null}
      </EvidenceGate>
    </View>
  );
}
