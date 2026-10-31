// One action of the plan (Step 7): what to do, why, how, what official
// sources say (and how far each line was checked), what's useful to have,
// the documents to prepare in the app and the places that can help. How it
// gets done depends on the action: a reviewed document or answered
// questions finish it in the app; anything done elsewhere is the person's
// word ("I've done this"), labelled as such, never as checked.
import { useAuth } from "@clerk/expo";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ClaimList,
  GuidanceSkeleton,
  StatusPill,
} from "@/components/guidance/guidance-parts";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { Disclosure } from "@/components/report/disclosure";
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

    // The step's own tool is the one main button: the document it needs,
    // help nearby, or its questions. "I've done this" otherwise.
    const mainDocument =
      spec.completion.kind === "document" ? spec.completion.document : spec.documents[0];
    const mainPlace = mainDocument ? undefined : action.placeCategories[0];
    const needsAnswers =
      spec.completion.kind === "answers" && action.questionIds.length > 0 && status !== "completed";
    const documentLabel = (kind: DocumentKind) => {
      const doc = documents.get(kind);
      const name = t(`guidance.documents.names.${kind}`);
      return doc?.reviewedAt
        ? t("guidance.flow.ctaView", { name })
        : doc
          ? t("guidance.flow.ctaOpen", { name })
          : t("guidance.flow.ctaPrepare", { name });
    };
    const openPlaces = (category: (typeof action.placeCategories)[number]) =>
      router.push({ pathname: "/incident/[id]/nearby", params: { id, action: action.type, category } });
    const main = needsAnswers
      ? {
          label: t("guidance.flow.ctaAnswer"),
          icon: { ios: "bubble.left.and.text.bubble.right.fill", android: "quiz" } as const,
          onPress: () => router.push({ pathname: "/incident/[id]/questions", params: { id } }),
        }
      : mainDocument
        ? { label: documentLabel(mainDocument), icon: DOCUMENT_ICONS[mainDocument], onPress: () => openDocument(mainDocument) }
        : mainPlace
          ? {
              label: t("guidance.flow.ctaFind", { category: t(`guidance.places.categories.${mainPlace}`) }),
              icon: PLACE_ICONS[mainPlace],
              onPress: () => openPlaces(mainPlace),
            }
          : null;
    const otherDocuments = spec.documents.filter((k) => k !== mainDocument);
    const otherPlaces = action.placeCategories.filter((c) => c !== mainPlace);
    const canMark = spec.completion.kind === "person" && status !== "completed" && status !== "not_applicable";
    const marked = stored && stored.status !== "not_started" && stored.markedBy === "person";
    const hasDetails =
      !!action.why || action.needs.length > 0 || claims.length > 0 ||
      otherDocuments.length > 0 || otherPlaces.length > 0 || action.limitations.length > 0;

    content = (
      <ReportLanguageProvider value={plan.language}>
        <View className="mt-2 flex-row items-center gap-3">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-select dark:bg-select-dark">
            <SymbolView name={ACTION_ICONS[action.type]} size={22} tintColor={palette.electric} />
          </View>
          {status === "completed" || status === "not_applicable" || status === "blocked" ? (
            <StatusPill status={status} />
          ) : null}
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

        {main ? (
          <Pressable
            accessibilityRole="button"
            onPress={main.onPress}
            className="mt-5 h-14 flex-row items-center justify-center gap-2.5 rounded-full bg-electric px-5 active:opacity-90 dark:bg-electric-dark"
          >
            <SymbolView name={main.icon} size={19} tintColor={palette.onElectric} />
            <AppText weight="bold" numberOfLines={1} className="shrink text-[16px] text-on-electric dark:text-on-electric-dark">
              {main.label}
            </AppText>
          </Pressable>
        ) : null}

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

        {/* Everything else, one tap away. */}
        {hasDetails ? (
          <View className="mt-6">
            <Disclosure title={t("guidance.flow.moreDetails")} icon={{ ios: "text.alignleft", android: "notes" }}>
              <View className="gap-5 px-4 pb-4">
                {action.why ? (
                  <Detail title={t("guidance.action.why")}>
                    <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark" selectable>
                      {action.why}
                    </ContentText>
                  </Detail>
                ) : null}
                {action.needs.length > 0 ? (
                  <Detail title={t("guidance.action.needs")}>
                    {action.needs.map((need, i) => (
                      <ContentText key={i} className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                        {`• ${need}`}
                      </ContentText>
                    ))}
                  </Detail>
                ) : null}
                {claims.length > 0 ? (
                  <Detail title={t("guidance.action.sources")}>
                    <ClaimList claims={claims} sources={plan.sources} />
                  </Detail>
                ) : null}
                {otherDocuments.length > 0 || otherPlaces.length > 0 ? (
                  <Detail title={t("guidance.action.tools")}>
                    {otherDocuments.map((kind) => (
                      <ToolRow
                        key={kind}
                        icon={DOCUMENT_ICONS[kind]}
                        title={t(`guidance.documents.names.${kind}`)}
                        hint={
                          documents.get(kind)?.reviewedAt
                            ? t(kind.endsWith("checklist") ? "guidance.documents.confirmed" : "guidance.documents.reviewed", {
                                date: formatDate(documents.get(kind)!.reviewedAt!, locale),
                              })
                            : t(`guidance.documents.hints.${kind}`)
                        }
                        trailing=""
                        onPress={() => openDocument(kind)}
                      />
                    ))}
                    {otherPlaces.map((category) => (
                      <ToolRow
                        key={category}
                        icon={PLACE_ICONS[category]}
                        title={t(`guidance.places.categories.${category}`)}
                        hint={t("guidance.places.caution")}
                        trailing=""
                        onPress={() => openPlaces(category)}
                      />
                    ))}
                  </Detail>
                ) : null}
                {action.limitations.length > 0 ? (
                  <Detail title={t("guidance.limitations")}>
                    {action.limitations.map((l, i) => (
                      <ContentText key={i} className="text-[14px] leading-[20px] text-muted dark:text-muted-dark">
                        {`• ${l}`}
                      </ContentText>
                    ))}
                  </Detail>
                ) : null}
              </View>
            </Disclosure>
          </View>
        ) : null}

        {/* Finishing it: one button, and a quiet way out. */}
        <View className="mt-8 gap-1">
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
          {canMark ? (
            main ? (
              <SecondaryButton
                label={t("guidance.action.markDone")}
                busy={saving === "completed"}
                disabled={saving !== null}
                onPress={() => void mark("completed")}
              />
            ) : (
              <PrimaryButton
                label={t("guidance.action.markDone")}
                onPress={() => void mark("completed")}
                busy={saving === "completed"}
                disabled={saving !== null}
              />
            )
          ) : null}
          {status === "not_applicable" || marked ? (
            <TextButton
              label={t("guidance.action.undo")}
              busy={saving === "not_started"}
              disabled={saving !== null}
              onPress={() => void mark("not_started")}
            />
          ) : status !== "completed" ? (
            <TextButton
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

/** A titled block inside "More details". */
function Detail({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-1.5">
      <AppText weight="semibold" className="text-[14px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

/** A quiet choice under the main buttons ("Not relevant to me", "Undo"). */
function TextButton({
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
      className="h-11 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
    >
      <Pulse active={!!busy}>
        <AppText weight="semibold" className="text-[15px] text-muted dark:text-muted-dark">
          {label}
        </AppText>
      </Pulse>
    </Pressable>
  );
}
