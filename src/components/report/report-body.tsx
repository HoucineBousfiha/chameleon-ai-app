import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { Disclosure } from "@/components/report/disclosure";
import { EvidenceStrip } from "@/components/report/evidence-strip";
import { FollowUpQuestions } from "@/components/report/follow-up-questions";
import { KeyMoments } from "@/components/report/key-moments";
import { ObservationItem } from "@/components/report/observation-item";
import {
  Badge,
  ContentText,
  LinkButton,
  ReportLanguageProvider,
  Row,
  Section,
  SourceText,
} from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { CheckIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import {
  INCIDENT_TYPE_ICONS,
  INCIDENT_TYPE_LABEL_KEYS,
  formatDuration,
} from "@/lib/incidents/presentation";
import type { IncidentDetail } from "@/lib/incidents/repository";
import type {
  EvidenceEntry,
  Observation,
  ReportContent,
} from "@/lib/reports/model";
import {
  evidenceById,
  evidenceName,
  formatClock,
  formatDate,
  formatOffset,
  offsetLabel,
  speakerIndex,
} from "@/lib/reports/presentation";
import { countryName, flagOf } from "@/lib/region/country-names";
import { usePalette } from "@/theme/use-palette";

// The AI report (Step 5; design/AI-report-enhaced-version.png), built to be
// read top-down in a minute: what was found, the key moments, possible
// explanations, what's still unclear, then the questions that would make
// it better. Everything else (every finding, the timeline, transcripts,
// the person's own account, the evidence list) is one tap away under
// "More details". Observed facts, the person's account and possible
// explanations stay labelled apart. No next steps, contacts or exports:
// those belong to the separate Guidance step.

const KIND_ICONS: Record<EvidenceEntry["kind"], SymbolViewProps["name"]> = {
  video: { ios: "video.fill", android: "videocam" },
  photo: { ios: "photo.fill", android: "photo" },
  voice: { ios: "waveform", android: "graphic_eq" },
};

const Label = ({ children }: { children: string }) => (
  <AppText
    className="text-[12px] text-muted dark:text-muted-dark"
    style={{ textAlign: "left" }}
  >
    {children}
  </AppText>
);

/** The heading of a card inside a section ("Missing information"). */
const CardTitle = ({ children }: { children: string }) => (
  <AppText
    weight="semibold"
    className="mb-1 text-[14px] text-ink dark:text-ink-dark"
    style={{ textAlign: "left" }}
  >
    {children}
  </AppText>
);

/** A small muted line with a leading icon (disclaimers, dates). */
function Note({
  icon,
  children,
}: {
  icon: SymbolViewProps["name"];
  children: string;
}) {
  const { palette } = usePalette();
  return (
    <View className="flex-row items-center gap-1.5">
      <SymbolView name={icon} size={14} tintColor={palette.muted} />
      <AppText
        className="flex-1 text-[13px] text-muted dark:text-muted-dark"
        style={{ textAlign: "left" }}
      >
        {children}
      </AppText>
    </View>
  );
}

/** One of the three facts under the summary: value on top, what it is below. */
function FactCard({
  leading,
  value,
  label,
}: {
  leading: ReactNode;
  value: string;
  label: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      className="flex-1 gap-1 rounded-[14px] border border-line bg-sheet px-3 py-2.5 dark:border-line-dark dark:bg-sheet-dark"
    >
      <View className="flex-row items-center gap-1.5">
        {leading}
        <AppText
          weight="semibold"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          className="flex-1 text-[14px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {value}
        </AppText>
      </View>
      <AppText
        numberOfLines={2}
        className="text-[12px] leading-[16px] text-muted dark:text-muted-dark"
        style={{ textAlign: "left" }}
      >
        {label}
      </AppText>
    </View>
  );
}

/** An item in "What's still unclear": icon + text in the report's language. */
function UnclearItem({
  icon,
  tint,
  text,
}: {
  icon: SymbolViewProps["name"];
  tint: string;
  text: string;
}) {
  return (
    <View className="flex-row items-start gap-2.5 py-1.5">
      <View className="mt-0.5">
        <SymbolView name={icon} size={16} tintColor={tint} />
      </View>
      <View className="flex-1">
        <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
          {text}
        </ContentText>
      </View>
    </View>
  );
}

export function ReportBody({
  incident,
  report,
  drafts,
  onDraftChange,
}: {
  /** The draft on this device: its originals are what "View clip" opens. */
  incident: IncidentDetail | null;
  report: ReportContent;
  /** Answers being typed to the follow-up questions. */
  drafts: Record<string, string>;
  onDraftChange: (questionId: string, answer: string) => void;
}) {
  const { t } = useTranslation();
  const { language, locale } = useLanguage();
  const { palette } = usePalette();
  const evidence = evidenceById(report);
  const observations = new Map(report.observations.map((o) => [o.id, o]));
  const media = new Map(incident?.media.map((m) => [m.id, m]) ?? []);

  // Only photos and videos still on this device can be opened.
  const opener = (o: Pick<Observation, "evidenceId" | "startSec">) =>
    incident && o.evidenceId && media.has(o.evidenceId)
      ? () =>
          router.push({
            pathname: "/incident/[id]/media/[evidenceId]",
            params: {
              id: incident.id,
              evidenceId: o.evidenceId!,
              ...(o.startSec != null ? { at: String(o.startSec) } : {}),
            },
          })
      : undefined;

  const observed = report.observations.filter((o) => o.basis === "observed");
  // Observed facts not already shown as key moments, grouped by sense.
  const otherObserved = observed.filter((o) => !o.keyMoment);
  const observedGroups = [
    {
      key: "visual",
      label: t("report.findings.visual"),
      items: otherObserved.filter((o) => o.modality === "visual"),
    },
    {
      key: "audio",
      label: t("report.findings.audio"),
      items: otherObserved.filter(
        (o) => o.modality === "audio" || o.modality === "transcript",
      ),
    },
    {
      key: "other",
      label: t("report.findings.other"),
      items: otherObserved.filter((o) => o.modality === "metadata"),
    },
  ].filter((group) => group.items.length > 0);
  const inferred = report.observations.filter(
    (o) => o.basis === "interpretation",
  );
  const keyMoments = report.observations.filter((o) => o.keyMoment);
  const user = report.userProvided;
  const hasAccount =
    !!user.description ||
    !!user.accountSummary ||
    user.conflicts.length > 0 ||
    user.answers.length > 0;
  const hasUnclear =
    report.missingInformation.length > 0 ||
    report.limitations.length > 0 ||
    user.conflicts.length > 0;

  const category = report.category;
  const categoryLabel =
    category.value === "unknown"
      ? t("report.category.unknown")
      : t(INCIDENT_TYPE_LABEL_KEYS[category.value]);
  const region = report.region;
  const regionValue =
    region.status === "unknown" || !region.country
      ? t("report.region.unknownShort")
      : countryName(region.country, language);

  const renderList = (items: Observation[]) =>
    items.map((o, i) => (
      <ObservationItem
        key={o.id}
        observation={o}
        evidence={o.evidenceId ? evidence.get(o.evidenceId) : undefined}
        first={i === 0}
        onOpen={opener(o)}
      />
    ));

  return (
    <ReportLanguageProvider value={report.language}>
      {report.completeness === "complete" ? (
        <View className="mt-2 flex-row items-center gap-3 rounded-[16px] border border-success bg-success-soft px-4 py-3.5 dark:border-success-dark dark:bg-success-soft-dark">
          <View className="h-7 w-7 items-center justify-center rounded-full bg-success dark:bg-success-dark">
            <CheckIcon size={13} color={palette.onElectric} />
          </View>
          <AppText
            weight="semibold"
            className="flex-1 text-[16px] text-success dark:text-success-dark"
            style={{ textAlign: "left" }}
          >
            {t("report.complete")}
          </AppText>
        </View>
      ) : (
        <View className="mt-2 flex-row items-start gap-3 rounded-[16px] border border-line bg-sheet px-4 py-3.5 dark:border-line-dark dark:bg-sheet-dark">
          <SymbolView
            name={{ ios: "exclamationmark.triangle.fill", android: "warning" }}
            size={20}
            tintColor={palette.danger}
          />
          <AppText
            className="flex-1 text-[14px] leading-[20px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {t("report.status.partial")}
          </AppText>
        </View>
      )}

      {/* What we found: the summary and the three facts that frame it. */}
      <View className="mt-6 gap-3">
        <AppText
          weight="bold"
          accessibilityRole="header"
          className="text-[22px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {t("report.summary")}
        </AppText>
        <ContentText
          className="text-[16px] leading-[24px] text-ink dark:text-ink-dark"
          selectable
        >
          {report.summary}
        </ContentText>
        <Note icon={{ ios: "info.circle", android: "info" }}>
          {t("report.notLegal")}
        </Note>

        <View className="mt-1 flex-row gap-2">
          <FactCard
            leading={
              <SymbolView
                name={
                  category.value === "unknown"
                    ? { ios: "questionmark.circle", android: "help" }
                    : INCIDENT_TYPE_ICONS[category.value]
                }
                size={16}
                tintColor={palette.electric}
              />
            }
            value={categoryLabel}
            label={t("report.category.title")}
          />
          <FactCard
            leading={
              <SymbolView
                name={{ ios: "checkmark.shield", android: "verified_user" }}
                size={16}
                tintColor={
                  report.evidenceQuality === "good"
                    ? palette.electric
                    : palette.danger
                }
              />
            }
            value={t(`report.quality.${report.evidenceQuality}`)}
            label={t("report.quality.label")}
          />
          <FactCard
            leading={
              region.country && region.status !== "unknown" ? (
                <AppText className="text-[15px]">
                  {flagOf(region.country)}
                </AppText>
              ) : (
                <SymbolView
                  name={{ ios: "globe", android: "public" }}
                  size={16}
                  tintColor={palette.muted}
                />
              )
            }
            value={regionValue}
            label={
              region.status === "uncertain"
                ? t("report.region.notConfirmed")
                : t("report.region.label")
            }
          />
        </View>

        {category.reason ? (
          <View className="gap-1.5 rounded-[14px] bg-select px-3.5 py-3 dark:bg-select-dark">
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <AppText
                weight="semibold"
                className="text-[13px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {t("report.category.why")}
              </AppText>
              <Badge
                label={t(`report.confidence.${category.confidence}`)}
                tone="neutral"
              />
            </View>
            <ContentText className="text-[14px] leading-[20px] text-ink dark:text-ink-dark">
              {category.reason}
            </ContentText>
          </View>
        ) : null}
        {category.userHint && category.userHint !== category.value ? (
          <AppText
            className="text-[13px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {t("report.category.yourChoice", {
              type: t(INCIDENT_TYPE_LABEL_KEYS[category.userHint]),
            })}
          </AppText>
        ) : null}
        <Note icon={{ ios: "calendar", android: "calendar_today" }}>
          {t("report.generated", {
            date: formatDate(report.generatedAt, locale),
          })}
        </Note>
      </View>

      {keyMoments.length > 0 ? (
        <Section title={t("report.keyMoments")}>
          <KeyMoments
            moments={keyMoments}
            evidence={evidence}
            media={media}
            onOpen={(o) => opener(o)?.()}
          />
        </Section>
      ) : null}

      {observedGroups.length > 0 ? (
        <Section title={t("report.observedFacts")}>
          <View className="mt-2 gap-2.5">
            {observedGroups.map((group) => (
              <View
                key={group.key}
                className="rounded-[16px] border border-line bg-sheet px-3.5 pt-2.5 dark:border-line-dark dark:bg-sheet-dark"
              >
                <CardTitle>{group.label}</CardTitle>
                {renderList(group.items)}
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {report.interpretations.length > 0 || inferred.length > 0 ? (
        <Section
          title={t("report.interpretations.title")}
          note={t("report.interpretations.note")}
        >
          <View className="mt-2 gap-2.5">
            {[
              ...report.interpretations.map((item) => ({
                key: item.statement,
                text: item.statement,
                badge: t(`report.confidence.${item.confidence}`),
              })),
              ...inferred.map((o) => ({
                key: o.id,
                text: o.description,
                badge: t("report.basis.interpretation"),
              })),
            ].map((item) => (
              <View
                key={item.key}
                className="flex-row items-start gap-3 rounded-[16px] border border-line bg-sheet p-3.5 dark:border-line-dark dark:bg-sheet-dark"
              >
                <View className="h-9 w-9 items-center justify-center rounded-full bg-select dark:bg-select-dark">
                  <SymbolView
                    name={{ ios: "lightbulb", android: "lightbulb" }}
                    size={17}
                    tintColor={palette.electric}
                  />
                </View>
                <View className="flex-1 gap-1.5">
                  <Badge label={item.badge} tone="interpretation" />
                  <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                    {item.text}
                  </ContentText>
                </View>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {hasUnclear ? (
        <Section title={t("report.unclear.title")}>
          <View className="mt-2 gap-3">
            {report.missingInformation.length > 0 ? (
              <View className="rounded-[16px] border border-line bg-sheet px-3.5 py-2.5 dark:border-line-dark dark:bg-sheet-dark">
                <CardTitle>{t("report.missing")}</CardTitle>
                {report.missingInformation.map((text) => (
                  <UnclearItem
                    key={text}
                    icon={{ ios: "questionmark.circle", android: "help" }}
                    tint={palette.electric}
                    text={text}
                  />
                ))}
              </View>
            ) : null}
            {report.limitations.length > 0 || user.conflicts.length > 0 ? (
              <View className="rounded-[16px] border border-line bg-sheet px-3.5 py-2.5 dark:border-line-dark dark:bg-sheet-dark">
                <CardTitle>{t("report.limitations")}</CardTitle>
                {[...user.conflicts, ...report.limitations].map((text) => (
                  <UnclearItem
                    key={text}
                    icon={{
                      ios: "exclamationmark.triangle",
                      android: "warning",
                    }}
                    tint={palette.danger}
                    text={text}
                  />
                ))}
              </View>
            ) : null}
          </View>
        </Section>
      ) : null}

      {report.followUpQuestions.length > 0 && incident ? (
        <Section title={t("report.questions.title")}>
          <FollowUpQuestions
            questions={report.followUpQuestions}
            drafts={drafts}
            onChange={onDraftChange}
          />
        </Section>
      ) : null}

      <Section title={t("report.details.title")}>
        <View className="mt-2 gap-2.5">
          {report.timeline.length > 0 ? (
            <Disclosure
              title={t("report.timeline.title")}
              icon={{ ios: "clock", android: "schedule" }}
            >
              <View className="pt-2">
                <Label>{t("report.timeline.note")}</Label>
              </View>
              {report.timeline.map((entry, i) => {
                if (entry.kind === "capture") {
                  const e = evidence.get(entry.evidenceId);
                  if (!e) return null;
                  return (
                    <Row key={`c-${entry.evidenceId}`} first={i === 0}>
                      <View className="flex-row items-center gap-2">
                        <SymbolView
                          name={KIND_ICONS[e.kind]}
                          size={14}
                          tintColor={palette.muted}
                        />
                        <AppText
                          weight="semibold"
                          className="text-[13px] text-muted dark:text-muted-dark"
                        >
                          {formatClock(entry.at, locale)}
                        </AppText>
                        <AppText
                          className="flex-1 text-[14px] text-ink dark:text-ink-dark"
                          style={{ textAlign: "left" }}
                        >
                          {t(
                            `report.timeline.${e.origin === "library" ? "imported" : "captured"}.${e.kind}`,
                            { index: e.index },
                          )}
                        </AppText>
                      </View>
                    </Row>
                  );
                }
                const o = observations.get(entry.observationId);
                if (!o) return null;
                const e = o.evidenceId ? evidence.get(o.evidenceId) : undefined;
                const offset = offsetLabel(t, o);
                return (
                  <Row key={`o-${o.id}`} first={i === 0}>
                    <View className="flex-row flex-wrap items-center gap-1.5">
                      {entry.at ? (
                        <AppText
                          weight="semibold"
                          className="text-[13px] text-muted dark:text-muted-dark"
                        >
                          {e?.kind === "photo"
                            ? formatClock(entry.at, locale)
                            : t("report.approximately", {
                                time: formatClock(entry.at, locale),
                              })}
                        </AppText>
                      ) : null}
                      <Badge
                        label={t(`report.basis.${o.basis}`)}
                        tone={
                          o.basis === "observed" ? "observed" : "interpretation"
                        }
                      />
                      {e ? (
                        <Badge
                          label={
                            offset
                              ? `${evidenceName(t, e)} · ${offset}`
                              : evidenceName(t, e)
                          }
                          tone="neutral"
                        />
                      ) : null}
                    </View>
                    <ContentText className="text-[14px] leading-[20px] text-ink dark:text-ink-dark">
                      {o.description}
                    </ContentText>
                  </Row>
                );
              })}
            </Disclosure>
          ) : null}

          {report.transcripts.map((transcript) => {
            const e = evidence.get(transcript.evidenceId);
            if (!e) return null;
            return (
              <Disclosure
                key={`t-${transcript.evidenceId}`}
                title={`${t("report.transcripts.title")} · ${evidenceName(t, e)}`}
                icon={{ ios: "text.quote", android: "format_quote" }}
                count={transcript.segments.length}
              >
                {transcript.timing ? (
                  <View className="pt-2">
                    <Label>
                      {transcript.timing === "word"
                        ? t("report.transcripts.word")
                        : t("report.transcripts.approximate")}
                    </Label>
                  </View>
                ) : null}
                {transcript.segments.map((s, i) => {
                  const speaker = speakerIndex(s.speaker);
                  const open =
                    e.kind === "video"
                      ? opener({
                          evidenceId: e.evidenceId,
                          startSec: s.startSec,
                        })
                      : undefined;
                  return (
                    <Row key={i} first={i === 0}>
                      <View className="flex-row flex-wrap items-center gap-1.5">
                        {s.startSec != null ? (
                          <Badge
                            label={
                              transcript.timing === "word"
                                ? formatOffset(s.startSec)
                                : t("report.approximately", {
                                    time: formatOffset(s.startSec),
                                  })
                            }
                            tone="neutral"
                          />
                        ) : null}
                        {speaker != null ? (
                          <Badge
                            label={t("report.transcripts.speaker", {
                              index: speaker,
                            })}
                            tone="neutral"
                          />
                        ) : null}
                        {s.unclear ? (
                          <Badge
                            label={t("report.transcripts.unclear")}
                            tone="warning"
                          />
                        ) : null}
                      </View>
                      <SourceText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                        {s.text}
                      </SourceText>
                      {s.translation ? (
                        <ContentText className="text-[14px] leading-[20px] text-muted dark:text-muted-dark">
                          {`${t("report.translation")}: ${s.translation}`}
                        </ContentText>
                      ) : null}
                      {open ? (
                        <LinkButton
                          label={t("report.viewClip")}
                          icon={{
                            ios: "play.rectangle.fill",
                            android: "smart_display",
                          }}
                          onPress={open}
                        />
                      ) : null}
                    </Row>
                  );
                })}
              </Disclosure>
            );
          })}

          {hasAccount ? (
            <Disclosure
              title={t("report.account.title")}
              icon={{ ios: "person.text.rectangle", android: "badge" }}
            >
              {user.description ? (
                <Row first>
                  <Label>{t("report.account.description")}</Label>
                  <SourceText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                    {user.description}
                  </SourceText>
                </Row>
              ) : null}
              {user.accountSummary ? (
                <Row first={!user.description}>
                  <Label>{t("report.account.summary")}</Label>
                  <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                    {user.accountSummary}
                  </ContentText>
                </Row>
              ) : null}
              {user.answers.length > 0 ? (
                <Row first={!user.description && !user.accountSummary}>
                  <Label>{t("report.account.answers")}</Label>
                  {user.answers.map((a) => (
                    <View key={a.questionId} className="gap-0.5">
                      <ContentText className="text-[13px] text-muted dark:text-muted-dark">
                        {a.question}
                      </ContentText>
                      <SourceText className="text-[15px] text-ink dark:text-ink-dark">
                        {a.answer}
                      </SourceText>
                    </View>
                  ))}
                </Row>
              ) : null}
            </Disclosure>
          ) : null}

          <Disclosure
            title={t("report.evidence.title")}
            icon={{ ios: "photo.on.rectangle", android: "perm_media" }}
            count={report.evidence.length}
          >
            {incident && incident.media.length > 0 ? (
              <View className="pb-1 pt-3">
                <EvidenceStrip
                  incidentId={incident.id}
                  media={incident.media}
                />
              </View>
            ) : null}
            {report.evidence.map((e, i) => (
              <Row
                key={e.evidenceId}
                first={i === 0 && !incident?.media.length}
              >
                <View className="flex-row items-center gap-2.5">
                  <SymbolView
                    name={KIND_ICONS[e.kind]}
                    size={16}
                    tintColor={palette.electric}
                  />
                  <AppText
                    weight="semibold"
                    className="flex-1 text-[15px] text-ink dark:text-ink-dark"
                    style={{ textAlign: "left" }}
                  >
                    {[
                      evidenceName(t, e),
                      e.durationMs != null
                        ? formatDuration(e.durationMs)
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </AppText>
                  <Badge
                    label={
                      e.issue
                        ? t(`report.evidence.issue.${e.issue}`)
                        : t("report.evidence.analyzed")
                    }
                    tone={e.issue ? "warning" : "observed"}
                  />
                </View>
              </Row>
            ))}
          </Disclosure>
        </View>
      </Section>
    </ReportLanguageProvider>
  );
}
