// A prepared document (Step 7): written drafts (statement, timeline,
// complaint) and checklists (evidence, insurance). Every paragraph shows
// where it comes from (the evidence, the person, a possible explanation,
// or uncertain) and can be corrected; missing details are asked, never
// guessed. "I've reviewed it" / "Confirm checklist" is what completes the
// action. Export makes a PDF on this device and opens the share sheet only
// when the person taps it. Nothing is sent or submitted for them.
import { router, useLocalSearchParams, useNavigation, usePreventRemove } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ReportLink } from "@/components/feedback/report-link";
import { VerificationBadge } from "@/components/guidance/guidance-parts";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { CostNote, ReportLanguageProvider, StatusPanel } from "@/components/report/report-parts";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { CheckIcon } from "@/components/ui/icons";
import { KeyboardAwareScrollView, useRevealInput } from "@/components/ui/keyboard-aware";
import { KeyboardStickyFooter } from "@/components/ui/keyboard-sticky-footer";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Pulse, Skeleton, SkeletonScreen, SkeletonText } from "@/components/ui/skeleton";
import { LANGUAGES } from "@/i18n/languages";
import { useLanguage } from "@/i18n";
import { useGetToken } from "@/lib/auth/use-get-token";
import { documentEstimate } from "@/lib/billing/estimate";
import { saveDocument, useIncidentDocument } from "@/lib/guidance/api";
import { useCostLine, useDocumentRequest } from "@/lib/guidance/use-paid-guidance";
import {
  CHECKLIST_GROUPS,
  isDocumentKind,
  type DocumentContent,
  type IncidentDocument,
} from "@/lib/guidance/model";
import { exportDocumentPdf } from "@/lib/guidance/pdf";
import { openExternal } from "@/lib/guidance/presentation";
import { assessSafety } from "@/lib/guidance/safety";
import { goBack } from "@/lib/navigation";
import { useIncidentAnalysis } from "@/lib/reports/api";
import { evidenceName, formatClock, formatDate } from "@/lib/reports/presentation";
import { maybeAskForReview } from "@/lib/review/ask-for-review";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";
import { StatusChange } from "@/components/ui/status-change";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

type Edits = {
  blocks: Record<string, string>;
  fields: Record<string, string>;
  items: Record<string, boolean>;
};
const EMPTY: Edits = { blocks: {}, fields: {}, items: {} };
const isDirty = (e: Edits) =>
  Object.keys(e.blocks).length + Object.keys(e.fields).length + Object.keys(e.items).length > 0;

function DocumentSkeleton() {
  return (
    <SkeletonScreen>
      <View className="mt-2 gap-3">
        <Skeleton height={26} width="70%" radius={8} />
        <Skeleton height={56} radius={14} />
        {Array.from({ length: 4 }, (_, i) => (
          <View key={i} className="gap-2">
            <Skeleton height={12} width={90} radius={6} />
            <SkeletonText lines={3} lineHeight={13} />
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}

const BASIS_CLASSES = {
  observed: { box: "bg-select dark:bg-select-dark", text: "text-electric dark:text-electric-dark" },
  user_provided: { box: "bg-success-soft dark:bg-success-soft-dark", text: "text-success dark:text-success-dark" },
  interpretation: { box: "border border-line dark:border-line-dark", text: "text-muted dark:text-muted-dark" },
  uncertain: { box: "border border-danger dark:border-danger-dark", text: "text-danger dark:text-danger-dark" },
} as const;

export default function DocumentScreen() {
  const { t } = useTranslation();
  // Typing here keeps this field in view (above the keyboard and the bar).
  const reveal = useRevealInput();
  const { language, locale } = useLanguage();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const getToken = useGetToken();
  const navigation = useNavigation();
  const { id, kind: kindParam } = useLocalSearchParams<{ id: string; kind: string }>();
  const kind = isDocumentKind(kindParam) ? kindParam : "statement";
  const { state, refresh, replace } = useIncidentDocument(id, kind);
  const { state: analysis } = useIncidentAnalysis(id);
  const report = analysis.kind === "loaded" ? analysis.view.report : null;
  const [edits, setEdits] = useState<Edits>(EMPTY);
  const [busy, setBusy] = useState<"save" | "review" | "regenerate" | "export" | null>(null);
  const checklist = kind === "evidence_checklist" || kind === "insurance_checklist";
  // Written documents are written by the AI and cost credits; checklists
  // are built from the report on the server, free.
  const paid = !checklist;
  const prepare = useDocumentRequest(id, kind, paid);
  const cost = useCostLine(documentEstimate);
  const costNote = paid && cost.text ? cost.text : null;
  const explainCredits = () => router.push("/credits-info");

  // First visit: a checklist is prepared by itself; a written document
  // waits for the person to ask (it costs credits, shown on the button).
  const asked = useRef(false);
  useEffect(() => {
    if (state.kind !== "missing" || asked.current || paid) return;
    asked.current = true;
    void prepare().then((outcome) => {
      if (outcome.result === "ok") replace(outcome.value);
      else if (outcome.result === "failed") showToast(t("guidance.documents.saveFailed"), "error");
    });
  }, [paid, prepare, replace, state.kind, t]);

  const persist = async (review: boolean): Promise<IncidentDocument | null> => {
    setBusy(review ? "review" : "save");
    const saved = await saveDocument(() => getToken(), id, kind, { ...edits, review });
    setBusy(null);
    if (!saved) {
      showToast(t("guidance.documents.saveFailed"), "error");
      return null;
    }
    setEdits(EMPTY);
    replace(saved);
    return saved;
  };

  const dirty = isDirty(edits);
  // Leaving with unsaved edits is a decision: save or discard.
  usePreventRemove(dirty && busy === null, ({ data }) => {
    Alert.alert(t("guidance.documents.leaveTitle"), t("guidance.documents.leaveBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("guidance.documents.leaveDiscard"),
        style: "destructive",
        onPress: () => {
          setEdits(EMPTY);
          navigation.dispatch(data.action);
        },
      },
      {
        text: t("guidance.documents.leaveSave"),
        onPress: async () => {
          if (await persist(false)) navigation.dispatch(data.action);
        },
      },
    ]);
  });


  const doc = state.kind === "loaded" ? state.document : null;
  const content: DocumentContent | null = doc?.content ?? null;

  const regenerate = async () => {
    if (dirty && !(await persist(false))) return;
    setBusy("regenerate");
    const outcome = await prepare();
    setBusy(null);
    // Not paid for (paywall open) or the person kept their credits.
    if (outcome.result === "stopped") return;
    if (outcome.result === "failed") {
      showToast(t("guidance.documents.saveFailed"), "error");
      return;
    }
    const next = outcome.value;
    replace(next);
    if (next.status === "generating") {
      showToast(t("toast.draftRequested"));
      refresh();
    }
  };

  const exportPdf = async () => {
    if (!content) return;
    setBusy("export");
    try {
      await exportDocumentPdf({ content, report, t, language, incidentId: id, exportedAt: new Date() });
    } catch (error) {
      Sentry.captureException(error, { tags: { feature: "document-export" } });
      showToast(t("guidance.documents.exportFailed"), "error");
    } finally {
      setBusy(null);
    }
  };

  // A written document nobody asked for yet: the person decides.
  const askFirst = state.kind === "missing" && paid && !cost.loading && busy !== "regenerate";
  const phase: string | null = askFirst
    ? "ask"
    : state.kind === "loading" || state.kind === "missing" || doc?.status === "generating"
      ? null
      : state.kind === "unavailable"
        ? "unavailable"
        : doc?.status === "failed" && !content
          ? "failed"
          : "document";

  let body;
  if (askFirst) {
    body = (
      <StatusPanel
        icon={{ ios: "doc.text", android: "description" }}
        title={t(`guidance.documents.names.${kind}`)}
        body={t(`guidance.documents.hints.${kind}`)}
        action={{
          label: t("guidance.documents.write"),
          onPress: () => void regenerate(),
          disabled: busy !== null,
        }}
        note={costNote ? { text: costNote, onPress: explainCredits } : null}
      />
    );
  } else if (state.kind === "loading" || state.kind === "missing" || doc?.status === "generating") {
    body = (
      <>
        {doc?.status === "generating" ? (
          <View className="mb-3 mt-2 gap-1">
            <Pulse active>
              <AppText weight="semibold" className="text-[16px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {t("guidance.documents.generating")}
              </AppText>
            </Pulse>
            <AppText className="text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
              {t("guidance.documents.generatingNote")}
            </AppText>
          </View>
        ) : null}
        <DocumentSkeleton />
      </>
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
  } else if (doc?.status === "failed" && !content) {
    body = (
      <StatusPanel
        icon={{ ios: "exclamationmark.triangle", android: "warning" }}
        tone="danger"
        title={t("guidance.documents.failedTitle")}
        detail={t(`guidance.documents.failure.${doc.failure ?? "ai_unavailable"}`)}
        action={{ label: t("guidance.documents.retry"), onPress: () => void regenerate(), disabled: busy !== null }}
        note={costNote ? { text: costNote, onPress: explainCredits } : null}
      />
    );
  } else if (doc && content) {
    const { script, rtl } = LANGUAGES[content.language];
    const inputStyle = { fontFamily: fontFamily(script, "regular"), textAlign: rtl ? "right" : "left" } as const;
    const evidence = new Map(report?.evidence.map((e) => [e.evidenceId, e]) ?? []);
    const claims = new Map(content.claims.map((c) => [c.id, c]));
    const sources = new Map(content.sources.map((s) => [s.id, s]));

    body = (
      <ReportLanguageProvider value={content.language}>
        {doc.status === "failed" ? (
          <StatusPanel
            icon={{ ios: "exclamationmark.triangle", android: "warning" }}
            tone="danger"
            title={t("guidance.documents.failedTitle")}
            detail={t(`guidance.documents.failure.${doc.failure ?? "ai_unavailable"}`)}
          />
        ) : null}
        <AppText
          weight="extrabold"
          accessibilityRole="header"
          className="mt-2 text-[24px] leading-[31px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {content.title || t(`guidance.documents.names.${kind}`)}
        </AppText>

        <View className="mt-3 flex-row items-start gap-2.5 rounded-[14px] border border-line bg-sheet px-3.5 py-3 dark:border-line-dark dark:bg-sheet-dark">
          <SymbolView name={{ ios: "info.circle", android: "info" }} size={16} tintColor={palette.muted} />
          <AppText className="flex-1 text-[13px] leading-[19px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {kind === "complaint" ? t("guidance.documents.notOfficial") : t("guidance.documents.fromReport")}
          </AppText>
        </View>

        <StatusChange value={doc.reviewedAt ? "reviewed" : "draft"} radius={8}>
        {doc.reviewedAt ? (
          <AppText className="mt-2 text-[13px] text-success dark:text-success-dark" style={{ textAlign: "left" }}>
            {checklist
              ? t("guidance.documents.confirmed", { date: formatDate(doc.reviewedAt, locale) })
              : t("guidance.documents.reviewed", { date: formatDate(doc.reviewedAt, locale) })}
          </AppText>
        ) : null}
        </StatusChange>

        {!checklist && content.sections.length > 0 ? (
          <AppText className="mt-3 text-[12px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {t("guidance.documents.editHint")}
          </AppText>
        ) : null}

        {content.sections.map((section) => (
          <View key={section.id} className="mt-5 gap-3">
            <AppText weight="bold" className="text-[17px] text-ink dark:text-ink-dark" style={{ textAlign: "left", writingDirection: rtl ? "rtl" : "ltr" }}>
              {section.heading}
            </AppText>
            {section.blocks.map((block) => {
              const time = block.at
                ? block.approximate
                  ? t("guidance.documents.approximate", { time: formatClock(block.at, locale) })
                  : formatClock(block.at, locale)
                : null;
              return (
                <View key={block.id} className="gap-1.5">
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    {time ? (
                      <AppText weight="semibold" className="text-[12px] text-electric dark:text-electric-dark">
                        {time}
                      </AppText>
                    ) : null}
                    <View className={`rounded-full px-2 py-0.5 ${BASIS_CLASSES[block.basis].box}`}>
                      <AppText weight="semibold" className={`text-[11px] ${BASIS_CLASSES[block.basis].text}`}>
                        {t(`guidance.documents.basis.${block.basis}`)}
                      </AppText>
                    </View>
                    {block.edited || edits.blocks[block.id] !== undefined ? (
                      <AppText className="text-[11px] text-muted dark:text-muted-dark">
                        {t("guidance.documents.edited")}
                      </AppText>
                    ) : null}
                  </View>
                  <TextInput
                    accessibilityLabel={section.heading}
                    multiline
                    scrollEnabled={false}
                    value={edits.blocks[block.id] ?? block.text}
                    onFocus={reveal}
                    onChangeText={(text) => {
                      setEdits((e) => ({ ...e, blocks: { ...e.blocks, [block.id]: text } }));
                      reveal();
                    }}
                    maxLength={1200}
                    className="rounded-[12px] border border-line bg-sheet px-3 py-2.5 text-[15px] leading-[22px] text-ink dark:border-line-dark dark:bg-sheet-dark dark:text-ink-dark"
                    style={inputStyle}
                  />
                </View>
              );
            })}
          </View>
        ))}

        {content.missingFields.length > 0 ? (
          <View className="mt-6 gap-3 border-t border-line pt-5 dark:border-line-dark">
            <AppText weight="bold" className="text-[17px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
              {t("guidance.documents.missingTitle")}
            </AppText>
            <AppText className="text-[13px] leading-[19px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
              {t("guidance.documents.missingNote")}
            </AppText>
            {content.missingFields.map((field) => (
              <View key={field.id} className="gap-1.5">
                <AppText weight="semibold" className="text-[14px] text-ink dark:text-ink-dark" style={{ textAlign: "left", writingDirection: rtl ? "rtl" : "ltr" }}>
                  {field.label}
                </AppText>
                <TextInput
                  accessibilityLabel={field.label}
                  value={edits.fields[field.id] ?? field.answer ?? ""}
                  onFocus={reveal}
                  onChangeText={(text) => {
                    setEdits((e) => ({ ...e, fields: { ...e.fields, [field.id]: text } }));
                    reveal();
                  }}
                  placeholder={t("guidance.documents.missingPlaceholder")}
                  placeholderTextColor={palette.muted}
                  maxLength={200}
                  className="h-11 rounded-[12px] border border-line bg-sheet px-3 text-[15px] text-ink dark:border-line-dark dark:bg-sheet-dark dark:text-ink-dark"
                  style={inputStyle}
                />
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ busy: busy === "regenerate" }}
              disabled={busy !== null}
              onPress={() => void regenerate()}
              className="h-12 items-center justify-center rounded-full border border-line active:bg-select dark:border-line-dark dark:active:bg-select-dark"
            >
              <Pulse active={busy === "regenerate"}>
                <AppText weight="semibold" className="text-[15px] text-electric dark:text-electric-dark">
                  {t("guidance.documents.updateDraft")}
                </AppText>
              </Pulse>
            </Pressable>
            {costNote ? <CostNote text={costNote} onPress={explainCredits} /> : null}
          </View>
        ) : null}

        {CHECKLIST_GROUPS.map((group) => {
          const items = content.items.filter((i) => i.group === group);
          if (items.length === 0) return null;
          return (
            <View key={group} className="mt-5 gap-2">
              <AppText weight="bold" className="text-[16px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {t(`guidance.documents.groups.${group}`)}
              </AppText>
              {items.map((item) => {
                const checked = edits.items[item.id] ?? item.checked;
                const entry = item.evidenceId ? evidence.get(item.evidenceId) : undefined;
                const claim = item.claimId ? claims.get(item.claimId) : undefined;
                const source = claim ? sources.get(claim.sourceId) : undefined;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() =>
                      setEdits((e) => {
                        const next = { ...e.items };
                        if (!checked === item.checked) delete next[item.id];
                        else next[item.id] = !checked;
                        return { ...e, items: next };
                      })
                    }
                    className="flex-row items-start gap-3 rounded-[14px] border border-line bg-sheet px-3.5 py-3 active:bg-select dark:border-line-dark dark:bg-sheet-dark dark:active:bg-select-dark"
                  >
                    <View
                      className={`mt-0.5 h-5 w-5 items-center justify-center rounded-[6px] ${
                        checked ? "bg-electric dark:bg-electric-dark" : "border border-line dark:border-line-dark"
                      }`}
                    >
                      {checked ? <CheckIcon size={11} color={palette.onElectric} /> : null}
                    </View>
                    <View className="flex-1 gap-1">
                      <AppText className="text-[15px] leading-[21px] text-ink dark:text-ink-dark" style={{ textAlign: "left", writingDirection: entry ? undefined : rtl ? "rtl" : "ltr" }}>
                        {entry ? evidenceName(t, entry) : item.label}
                      </AppText>
                      {claim ? <VerificationBadge status={claim.status} /> : null}
                      {source ? (
                        <Pressable accessibilityRole="link" onPress={() => void openExternal(source.url)} className="self-start active:opacity-60">
                          <AppText weight="semibold" script="latin" className="text-[12px] text-electric dark:text-electric-dark">
                            {source.domain}
                          </AppText>
                        </Pressable>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          );
        })}

        <View className="mt-8 gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: busy === "export" }}
            disabled={busy !== null}
            onPress={() => void exportPdf()}
            className="h-12 flex-row items-center justify-center gap-2 rounded-full active:bg-select dark:active:bg-select-dark"
          >
            <Pulse active={busy === "export"} className="flex-row items-center gap-2">
              <SymbolView name={{ ios: "square.and.arrow.up", android: "share" }} size={16} tintColor={palette.electric} />
              <AppText weight="semibold" className="text-[15px] text-electric dark:text-electric-dark">
                {t("guidance.documents.export")}
              </AppText>
            </Pulse>
          </Pressable>
          {checklist ? (
            <Pressable
              accessibilityRole="button"
              disabled={busy !== null}
              onPress={() => void regenerate()}
              className="h-11 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
            >
              <Pulse active={busy === "regenerate"}>
                <AppText className="text-[14px] text-muted dark:text-muted-dark">{t("guidance.documents.rebuild")}</AppText>
              </Pulse>
            </Pressable>
          ) : null}
        </View>
      </ReportLanguageProvider>
    );
  }

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t(`guidance.documents.names.${kind}`)} onBack={goBack} />
      <EvidenceGate incidentId={id}>
        <KeyboardAwareScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 + insets.bottom }}
        >
          {/* Writing → the document (or failed). Already a skeleton while it's
              written, so the document only fades in. */}
          <StatusChange value={phase} placeholder={<DocumentSkeleton />} radius={16}>
            {body}
          </StatusChange>
          {doc?.content ? (
            <ReportLink
              target="ai_document"
              refs={{ incidentId: id, documentKind: kind, version: doc.updatedAt }}
            />
          ) : null}
        </KeyboardAwareScrollView>
        {/* Saving and reviewing stay above the keyboard while editing. */}
        {content && doc?.status !== "generating" && (dirty || !doc?.reviewedAt) ? (
          <KeyboardStickyFooter>
            <View className="flex-row gap-2">
              {dirty ? (
                <View className="flex-1">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ busy: busy === "save" }}
                    disabled={busy !== null}
                    onPress={async () => {
                      if (await persist(false)) showToast(t("toast.documentSaved"));
                    }}
                    className="h-12 items-center justify-center rounded-full border border-line active:bg-select dark:border-line-dark dark:active:bg-select-dark"
                  >
                    <Pulse active={busy === "save"}>
                      <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark">
                        {t("guidance.documents.save")}
                      </AppText>
                    </Pulse>
                  </Pressable>
                </View>
              ) : null}
              <View className="flex-1">
                <PrimaryButton
                  label={checklist ? t("guidance.documents.confirm") : t("guidance.documents.review")}
                  busy={busy === "review"}
                  disabled={busy !== null && busy !== "review"}
                  onPress={async () => {
                    if (await persist(true)) {
                      showToast(checklist ? t("toast.checklistConfirmed") : t("toast.documentReviewed"));
                      router.back();
                      // A document finished: a good moment to ask for a rating,
                      // unless the report shows signs of danger.
                      void maybeAskForReview({ calm: !report || assessSafety(report).level === "none" });
                    }
                  }}
                />
              </View>
            </View>
          </KeyboardStickyFooter>
        ) : null}
      </EvidenceGate>
    </View>
  );
}
