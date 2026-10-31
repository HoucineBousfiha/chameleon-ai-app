// One action of the plan (Step 7): what to do, why, how, what official
// sources say (and how far each line was checked), what's useful to have,
// the documents to prepare in the app and the places that can help. How it
// gets done depends on the action: a reviewed document or answered
// questions finish it in the app; anything done elsewhere is the person's
// word ("I've done this"), labelled as such, never as checked.
import { useAuth } from "@clerk/expo";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ClaimList,
  GuidanceSkeleton,
  StatusPill,
} from "@/components/guidance/guidance-parts";
import { ScreenHeader } from "@/components/navigation/screen-header";
import {
  ContentText,
  ReportLanguageProvider,
  StatusPanel,
} from "@/components/report/report-parts";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { PageSection } from "@/components/ui/page-section";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Pulse } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { setActionStatus, useGuidance } from "@/lib/guidance/api";
import {
  ACTION_SPECS,
  isActionType,
  type DocumentKind,
  type StoredActionStatus,
} from "@/lib/guidance/model";
import {
  ACTION_ICONS,
  DOCUMENT_ICONS,
  PLACE_ICONS,
} from "@/lib/guidance/presentation";
import { actionStatuses } from "@/lib/guidance/progress";
import { goBack } from "@/lib/navigation";
import { formatDate } from "@/lib/reports/presentation";
import { maybeAskForReview } from "@/lib/review/ask-for-review";
import { showToast } from "@/lib/toast";
import { usePalette } from "@/theme/use-palette";

function ToolRow({
  icon,
  title,
  hint,
  trailing,
  onPress,
}: {
  icon: Parameters<typeof SymbolView>[0]["name"];
  title: string;
  hint: string;
  trailing: string;
  onPress: () => void;
}) {
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={trailing ? `${title}, ${trailing}` : title}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-[16px] border border-line bg-sheet px-3.5 py-3 active:bg-select dark:border-line-dark dark:bg-sheet-dark dark:active:bg-select-dark"
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-select dark:bg-select-dark">
        <SymbolView name={icon} size={18} tintColor={palette.electric} />
      </View>
      <View className="flex-1 gap-0.5">
        <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
          {title}
        </AppText>
        <AppText className="text-[13px] leading-[18px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {hint}
        </AppText>
      </View>
      <AppText weight="semibold" className="text-[14px] text-electric dark:text-electric-dark">
        {trailing}
      </AppText>
      <ChevronForwardIcon size={16} color={palette.muted} rtl={rtl} />
    </Pressable>
  );
}

export default function ActionScreen() {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const { palette } = usePalette();
  const { id, type } = useLocalSearchParams<{ id: string; type: string }>();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const { state, refresh, update } = useGuidance(id);
  const [saving, setSaving] = useState<StoredActionStatus | null>(null);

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

  const view = state.kind === "loaded" ? state.view : null;
  const plan = view?.plan ?? null;
  const action = plan && isActionType(type) ? plan.actions.find((a) => a.type === type) : undefined;

  let content;
  if (state.kind === "loading") {
    content = <GuidanceSkeleton />;
  } else if (!view || !plan || !action) {
    content = (
      <StatusPanel
        icon={{ ios: "wifi.exclamationmark", android: "wifi_off" }}
        title={t("guidance.status.unavailableTitle")}
        body={t("guidance.status.unavailableBody")}
        action={{ label: t("guidance.status.retry"), onPress: refresh }}
      />
    );
  } else {
    const statuses = actionStatuses({
      plan,
      progress: view.progress,
      documents: view.documents,
      answers: view.answers,
    });
    const status = statuses.get(action.type) ?? "not_started";
    const spec = ACTION_SPECS[action.type];
    const stored = view.progress.find((p) => p.actionType === action.type);
    const claims = plan.claims.filter((c) => action.claimIds.includes(c.id));
    const titleOf = (t2: string) => plan.actions.find((a) => a.type === t2)?.title ?? t2;
    const documents = new Map(view.documents.map((d) => [d.kind, d]));

    const mark = async (next: StoredActionStatus) => {
      setSaving(next);
      const progress = await setActionStatus(() => getToken(), id, action.type, next);
      setSaving(null);
      if (!progress) {
        showToast(t("guidance.action.updateFailed"), "error");
        return;
      }
      update((v) => ({
        ...v,
        progress: [...v.progress.filter((p) => p.actionType !== action.type), progress],
      }));
      if (next === "completed") {
        showToast(t("toast.markedDone"));
        goBack();
        // A step done: a good moment to ask for a rating, unless this
        // incident shows safety warnings.
        void maybeAskForReview({ calm: plan?.safety.level === "none" });
      }
    };

    const openDocument = (kind: DocumentKind) =>
      router.push({ pathname: "/incident/[id]/document/[kind]", params: { id, kind, action: action.type } });

    content = (
      <ReportLanguageProvider value={plan.language}>
        <View className="mt-2 flex-row items-center gap-3">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-select dark:bg-select-dark">
            <SymbolView name={ACTION_ICONS[action.type]} size={22} tintColor={palette.electric} />
          </View>
          <StatusPill status={status} />
        </View>
        <ContentText weight="semibold" className="mt-3 text-[24px] leading-[31px] text-ink dark:text-ink-dark">
          {action.title}
        </ContentText>
        <ContentText className="mt-2 text-[16px] leading-[24px] text-ink dark:text-ink-dark" selectable>
          {action.what}
        </ContentText>

        {action.dependsOn.length > 0 && status === "blocked" ? (
          <AppText className="mt-3 text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {t("guidance.action.dependsOn", { actions: action.dependsOn.map(titleOf).join(" · ") })}
          </AppText>
        ) : null}
        {action.alternativeTo ? (
          <AppText className="mt-2 text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {t("guidance.action.alternative", { action: titleOf(action.alternativeTo) })}
          </AppText>
        ) : null}
        {status === "waiting_info" || spec.completion.kind === "answers" ? (
          action.questionIds.length > 0 && status !== "completed" ? (
            <View className="mt-4">
              <PrimaryButton label={t("guidance.action.waiting")} onPress={goBack} />
            </View>
          ) : null
        ) : null}

        <PageSection title={t("guidance.action.why")}>
          <ContentText className="mt-1 text-[15px] leading-[22px] text-ink dark:text-ink-dark" selectable>
            {action.why}
          </ContentText>
        </PageSection>

        {action.steps.length > 0 ? (
          <PageSection title={t("guidance.action.how")}>
            <View className="mt-2 gap-2.5">
              {action.steps.map((step, i) => (
                <View key={i} className="flex-row gap-3">
                  <View className="h-6 w-6 items-center justify-center rounded-full bg-select dark:bg-select-dark">
                    <AppText weight="bold" className="text-[12px] text-electric dark:text-electric-dark">
                      {new Intl.NumberFormat(locale).format(i + 1)}
                    </AppText>
                  </View>
                  <ContentText className="flex-1 text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                    {step}
                  </ContentText>
                </View>
              ))}
            </View>
          </PageSection>
        ) : null}

        {claims.length > 0 ? (
          <PageSection title={t("guidance.action.sources")} note={t("guidance.action.sourcesNote")}>
            <View className="mt-2">
              <ClaimList claims={claims} sources={plan.sources} />
            </View>
          </PageSection>
        ) : null}

        {action.needs.length > 0 ? (
          <PageSection title={t("guidance.action.needs")} note={t("guidance.action.needsNote")}>
            <View className="mt-2 gap-1.5">
              {action.needs.map((need, i) => (
                <View key={i} className="flex-row gap-2.5">
                  <AppText className="text-[15px] text-muted dark:text-muted-dark">•</AppText>
                  <ContentText className="flex-1 text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                    {need}
                  </ContentText>
                </View>
              ))}
            </View>
          </PageSection>
        ) : null}

        {spec.documents.length > 0 ? (
          <PageSection title={t("guidance.action.tools")}>
            <View className="mt-2 gap-2">
              {spec.documents.map((kind) => {
                const doc = documents.get(kind);
                const checklist = kind === "evidence_checklist" || kind === "insurance_checklist";
                const trailing = doc?.reviewedAt
                  ? t("guidance.statuses.completed")
                  : doc
                    ? t("guidance.documents.open")
                    : t("guidance.documents.prepare");
                const hint = doc?.reviewedAt
                  ? t(checklist ? "guidance.documents.confirmed" : "guidance.documents.reviewed", {
                      date: formatDate(doc.reviewedAt, locale),
                    })
                  : t(`guidance.documents.hints.${kind}`);
                return (
                  <ToolRow
                    key={kind}
                    icon={DOCUMENT_ICONS[kind]}
                    title={t(`guidance.documents.names.${kind}`)}
                    hint={hint}
                    trailing={trailing}
                    onPress={() => openDocument(kind)}
                  />
                );
              })}
            </View>
          </PageSection>
        ) : null}

        {action.placeCategories.length > 0 ? (
          <PageSection title={t("guidance.action.help")}>
            <View className="mt-2 gap-2">
              {action.placeCategories.map((category) => (
                <ToolRow
                  key={category}
                  icon={PLACE_ICONS[category]}
                  title={t(`guidance.places.categories.${category}`)}
                  hint={t("guidance.places.caution")}
                  trailing=""
                  onPress={() =>
                    router.push({
                      pathname: "/incident/[id]/nearby",
                      params: { id, action: action.type, category },
                    })
                  }
                />
              ))}
            </View>
          </PageSection>
        ) : null}

        {action.limitations.length > 0 ? (
          <PageSection title={t("guidance.limitations")}>
            <View className="mt-2 gap-1.5">
              {action.limitations.map((l, i) => (
                <ContentText key={i} className="text-[14px] leading-[20px] text-muted dark:text-muted-dark">
                  {`• ${l}`}
                </ContentText>
              ))}
            </View>
          </PageSection>
        ) : null}

        {/* Finishing it: only what the app can stand behind. */}
        <View className="mt-8 gap-2">
          {status === "completed" ? (
            <View className="flex-row items-center gap-2 rounded-[14px] bg-success-soft px-3.5 py-3 dark:bg-success-soft-dark">
              <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={18} tintColor={palette.success} />
              <AppText weight="semibold" className="flex-1 text-[14px] text-success dark:text-success-dark" style={{ textAlign: "left" }}>
                {stored?.status === "completed" && stored.markedBy === "person"
                  ? t("guidance.action.markedByYou")
                  : t("guidance.action.doneInApp")}
              </AppText>
            </View>
          ) : null}

          {spec.completion.kind === "person" && status !== "completed" && status !== "not_applicable" ? (
            <>
              <PrimaryButton
                label={t("guidance.action.markDone")}
                onPress={() => void mark("completed")}
                busy={saving === "completed"}
                disabled={saving !== null}
              />
              <AppText className="text-center text-[12px] leading-[17px] text-muted dark:text-muted-dark">
                {t("guidance.action.markDoneNote")}
              </AppText>
              {status === "not_started" ? (
                <SecondaryButton
                  label={t("guidance.action.start")}
                  busy={saving === "in_progress"}
                  disabled={saving !== null}
                  onPress={() => void mark("in_progress")}
                />
              ) : null}
            </>
          ) : null}

          {status === "not_applicable" || (stored && stored.status !== "not_started" && stored.markedBy === "person") ? (
            <SecondaryButton
              label={t("guidance.action.undo")}
              busy={saving === "not_started"}
              disabled={saving !== null}
              onPress={() => void mark("not_started")}
            />
          ) : status !== "completed" ? (
            <SecondaryButton
              label={t("guidance.action.notApplicable")}
              busy={saving === "not_applicable"}
              disabled={saving !== null}
              onPress={() => void mark("not_applicable")}
            />
          ) : null}
        </View>
      </ReportLanguageProvider>
    );
  }

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("guidance.title")} onBack={goBack} />
      <EvidenceGate incidentId={id}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 + insets.bottom }}
        >
          {content}
        </ScrollView>
      </EvidenceGate>
    </View>
  );
}

function SecondaryButton({
  label,
  onPress,
  busy,
  disabled,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled}
      onPress={onPress}
      className="h-12 items-center justify-center rounded-full border border-line active:bg-select dark:border-line-dark dark:active:bg-select-dark"
    >
      <Pulse active={!!busy}>
        <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark">
          {label}
        </AppText>
      </Pulse>
    </Pressable>
  );
}
