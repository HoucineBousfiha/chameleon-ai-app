import { SymbolView } from "expo-symbols";
import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import { useTranslation } from "react-i18next";
import { Pressable, TextInput, View } from "react-native";

import { Disclosure } from "@/components/report/disclosure";
import {
  ContentText,
  SourceText,
} from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { useRevealInput } from "@/components/ui/keyboard-aware";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Skeleton, SkeletonScreen, SkeletonText } from "@/components/ui/skeleton";
import { StatusChange } from "@/components/ui/status-change";
import { useLanguage } from "@/i18n";
import type {
  ActionStatus,
  Claim,
  ClaimStatus,
  GuidanceAction,
  GuidanceQuestion,
  GuidanceView,
  SourceRecord,
} from "@/lib/guidance/model";
import { callableNumber } from "@/lib/guidance/links";
import {
  ACTION_ICONS,
  callPlace,
  claimTone,
  openExternal,
  statusTone,
} from "@/lib/guidance/presentation";
import { countryName, flagOf } from "@/lib/region/country-names";
import { formatDate } from "@/lib/reports/presentation";
import { showToast } from "@/lib/toast";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

// Building blocks of the guidance screens. Labels follow the app language;
// the plan's own text follows the plan's language (ContentText, inside a
// ReportLanguageProvider), like the report.

const STATUS_CLASSES = {
  done: { box: "bg-success-soft dark:bg-success-soft-dark", text: "text-success dark:text-success-dark" },
  active: { box: "bg-select dark:bg-select-dark", text: "text-electric dark:text-electric-dark" },
  waiting: { box: "border border-danger dark:border-danger-dark", text: "text-danger dark:text-danger-dark" },
  muted: { box: "border border-line dark:border-line-dark", text: "text-muted dark:text-muted-dark" },
} as const;

export function StatusPill({ status }: { status: ActionStatus }) {
  const { t } = useTranslation();
  const classes = STATUS_CLASSES[statusTone(status)];
  return (
    <StatusChange value={status} className="self-start">
      <View className={`self-start rounded-full px-2.5 py-0.5 ${classes.box}`}>
        <AppText weight="semibold" className={`text-[12px] ${classes.text}`}>
          {t(`guidance.statuses.${status}`)}
        </AppText>
      </View>
    </StatusChange>
  );
}

const CLAIM_ICONS = {
  verified: { ios: "checkmark.seal.fill", android: "verified" },
  general: { ios: "info.circle.fill", android: "info" },
  warning: { ios: "exclamationmark.circle.fill", android: "error" },
} as const;

export function VerificationBadge({ status }: { status: ClaimStatus }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const tone = claimTone(status);
  const color =
    tone === "verified" ? palette.success : tone === "general" ? palette.muted : palette.danger;
  return (
    <View className="flex-row items-center gap-1.5 self-start">
      <SymbolView name={CLAIM_ICONS[tone]} size={14} tintColor={color} />
      <AppText
        weight="semibold"
        className={`text-[12px] ${
          tone === "verified"
            ? "text-success dark:text-success-dark"
            : tone === "general"
              ? "text-muted dark:text-muted-dark"
              : "text-danger dark:text-danger-dark"
        }`}
      >
        {t(`guidance.verification.${status}`)}
      </AppText>
    </View>
  );
}

/** "+212 522-203861", kept left-to-right inside Arabic text. */
function displayNumber(phone: string) {
  const formatted = phone.startsWith("+")
    ? (parsePhoneNumberFromString(phone)?.formatInternational() ?? phone)
    : phone;
  return `\u2066${formatted}\u2069`;
}

/**
 * Official information behind an action: what it says, how far it was
 * checked, the page's own words and a link to it. Claims that couldn't be
 * checked stay visible, labelled, so nothing is silently presented as fact.
 * A verified official number gets a Call button (the dialer opens; the
 * person places the call).
 */
export function ClaimList({
  claims,
  sources,
}: {
  claims: Claim[];
  sources: SourceRecord[];
}) {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const { palette } = usePalette();
  const byId = new Map(sources.map((s) => [s.id, s]));
  // Verified first, then the rest in their order. A statement its own page
  // doesn't support stays folded away: listed, never shown as guidance.
  const ordered = [...claims]
    .filter((c) => c.status !== "could_not_verify")
    .sort((a, b) => Number(b.status === "verified") - Number(a.status === "verified"));
  const unsupported = claims.filter((c) => c.status === "could_not_verify");
  const render = (list: Claim[]) =>
      list.map((claim) => {
        const source = byId.get(claim.sourceId);
        return (
          <View
            key={claim.id}
            className="gap-2 rounded-[14px] border border-line bg-sheet px-3.5 py-3 dark:border-line-dark dark:bg-sheet-dark"
          >
            <VerificationBadge status={claim.status} />
            <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
              {claim.statement}
            </ContentText>
            {claim.status !== "source_unavailable" ? (
              <View className="gap-1 border-s-2 border-line ps-3 dark:border-line-dark">
                <AppText
                  className="text-[12px] text-muted dark:text-muted-dark"
                  style={{ textAlign: "left" }}
                >
                  {t("guidance.action.quote")}
                </AppText>
                <SourceText className="text-[13px] leading-[19px] text-muted dark:text-muted-dark">
                  {`“${claim.quote}”`}
                </SourceText>
              </View>
            ) : null}
            {claim.status === "requires_confirmation" && claim.note ? (
              <AppText className="text-[13px] leading-[19px] text-muted dark:text-muted-dark">
                {t(`guidance.claimNotes.${claim.note}`)}
              </AppText>
            ) : null}
            {claim.status === "verified" && callableNumber(claim.phone) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("guidance.action.callContact", { number: claim.phone })}
                onPress={async () => {
                  if (!(await callPlace(claim.phone!))) {
                    showToast(t("guidance.places.callFailed"), "error");
                  }
                }}
                className="h-10 flex-row items-center justify-center gap-1.5 self-start rounded-full bg-electric px-4 active:opacity-80 dark:bg-electric-dark"
              >
                <SymbolView name={{ ios: "phone.fill", android: "call" }} size={15} tintColor={palette.onElectric} />
                <AppText weight="semibold" className="text-[14px] text-on-electric dark:text-on-electric-dark">
                  {t("guidance.action.callContact", { number: displayNumber(claim.phone!) })}
                </AppText>
              </Pressable>
            ) : null}
            {source ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`${t("guidance.action.openSource")}, ${source.domain}`}
                onPress={() => void openExternal(source.url)}
                className="flex-row items-center gap-1.5 self-start active:opacity-60"
              >
                <AppText
                  weight="semibold"
                  script="latin"
                  className="text-[13px] text-electric dark:text-electric-dark"
                >
                  {source.domain}
                </AppText>
                <AppText className="text-[12px] text-muted dark:text-muted-dark">
                  {`· ${t("guidance.action.checked", { date: formatDate(source.retrievedAt, locale) })}`}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        );
      });
  return (
    <View className="gap-2.5">
      {render(ordered)}
      {unsupported.length > 0 ? (
        <Disclosure
          title={t("guidance.verification.could_not_verify")}
          icon={{ ios: "exclamationmark.circle", android: "error" }}
          count={unsupported.length}
        >
          <View className="gap-2.5 px-3 pb-3">{render(unsupported)}</View>
        </Disclosure>
      ) : null}
    </View>
  );
}

/** One action in the plan list. */
/** The one thing to do next, first on the screen after safety. */
export function NextActionCard({
  action,
  status,
  onPress,
}: {
  action: GuidanceAction;
  status: ActionStatus;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t("guidance.next.label")}: ${action.title}`}
      onPress={onPress}
      className="mt-4 gap-3 rounded-[20px] bg-electric px-4 py-4 active:opacity-90 dark:bg-electric-dark"
    >
      <View className="flex-row items-center gap-2">
        <SymbolView name={ACTION_ICONS[action.type]} size={18} tintColor={palette.onElectric} />
        <AppText
          weight="semibold"
          className="flex-1 text-[13px] uppercase text-on-electric dark:text-on-electric-dark"
          style={{ textAlign: "left", letterSpacing: 0.4 }}
        >
          {t("guidance.next.label")}
        </AppText>
        {status !== "not_started" ? (
          <View className="rounded-full bg-on-electric/20 px-2.5 py-0.5 dark:bg-on-electric-dark/20">
            <AppText weight="semibold" className="text-[12px] text-on-electric dark:text-on-electric-dark">
              {t(`guidance.statuses.${status}`)}
            </AppText>
          </View>
        ) : null}
      </View>
      <ContentText
        weight="semibold"
        className="text-[20px] leading-[27px] text-on-electric dark:text-on-electric-dark"
      >
        {action.title}
      </ContentText>
      <ContentText
        numberOfLines={3}
        className="text-[15px] leading-[22px] text-on-electric opacity-90 dark:text-on-electric-dark"
      >
        {action.what}
      </ContentText>
      {/* The one obvious thing to tap. */}
      <View className="mt-1 h-11 flex-row items-center justify-center gap-1.5 self-start rounded-full bg-on-electric px-5 dark:bg-on-electric-dark">
        <AppText weight="bold" className="text-[15px] text-electric dark:text-electric">
          {status === "in_progress" ? t("guidance.flow.continue") : t("guidance.flow.go")}
        </AppText>
        <ChevronForwardIcon size={15} color={palette.electric} rtl={rtl} />
      </View>
    </Pressable>
  );
}

export function ProgressOverview({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const n = new Intl.NumberFormat(locale);
  return (
    <View className="mt-4 gap-2">
      <View className="flex-row gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            className={`h-1.5 flex-1 rounded-full ${
              i < done ? "bg-success dark:bg-success-dark" : "bg-control dark:bg-control-dark"
            }`}
          />
        ))}
      </View>
      <AppText
        weight="semibold"
        className="text-[13px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left" }}
      >
        {t("guidance.progress", { done: n.format(done), total: n.format(total) })}
      </AppText>
      <AppText
        className="text-[12px] leading-[17px] text-muted dark:text-muted-dark"
        style={{ textAlign: "left" }}
      >
        {t("guidance.progressNote")}
      </AppText>
    </View>
  );
}

/** The plan's questions: short answers that may change what to do. */
export function QuestionsCard({
  questions,
  values,
  onChange,
}: {
  questions: GuidanceQuestion[];
  values: Record<string, string>;
  onChange: (id: string, value: string) => void;
}) {
  const { t } = useTranslation();
  // Typing here keeps this field in view (above the keyboard and the bar).
  const reveal = useRevealInput();
  const { palette } = usePalette();
  const { script, rtl } = useLanguage();
  return (
    <View className="gap-3">
      {questions.map((q) => (
        <View key={q.id} className="gap-1.5">
          <ContentText weight="semibold" className="text-[15px] leading-[21px] text-ink dark:text-ink-dark">
            {q.question}
          </ContentText>
          <TextInput
            accessibilityLabel={q.question}
            value={values[q.id] ?? ""}
            onFocus={reveal}
            onChangeText={(v) => {
              onChange(q.id, v);
              reveal();
            }}
            placeholder={t("guidance.questions.placeholder")}
            placeholderTextColor={palette.muted}
            maxLength={300}
            className="min-h-[46px] rounded-[12px] border border-line bg-canvas px-3 py-2.5 text-[15px] text-ink dark:border-line-dark dark:bg-canvas-dark dark:text-ink-dark"
            style={{
              fontFamily: fontFamily(script, "regular"),
              textAlign: rtl ? "right" : "left",
            }}
          />
        </View>
      ))}
    </View>
  );
}

/** The plan while it loads: safety space, next card, rows. */
export function GuidanceSkeleton() {
  return (
    <SkeletonScreen>
      <View className="mt-2 gap-3">
        <Skeleton height={44} radius={14} />
        <Skeleton height={168} radius={20} />
        <SkeletonText lines={2} lineHeight={13} />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} height={68} radius={16} />
        ))}
      </View>
    </SkeletonScreen>
  );
}

/** Where the plan applies: asks for the country when it isn't known. */
export function JurisdictionRow({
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

/** "Step 2 of 5" and a bar: in-app steps only, never the matter settled. */
export function StepProgress({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const n = new Intl.NumberFormat(locale);
  const current = Math.min(done + 1, total);
  return (
    <View className="mt-4 gap-2">
      <AppText
        weight="semibold"
        className="text-[13px] text-muted dark:text-muted-dark"
        style={{ textAlign: "left" }}
      >
        {done >= total
          ? t("guidance.progress", { done: n.format(done), total: n.format(total) })
          : t("guidance.flow.stepOf", { current: n.format(current), total: n.format(total) })}
      </AppText>
      <View className="flex-row gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            className={`h-1.5 flex-1 rounded-full ${
              i < done
                ? "bg-success dark:bg-success-dark"
                : i === done
                  ? "bg-electric dark:bg-electric-dark"
                  : "bg-control dark:bg-control-dark"
            }`}
          />
        ))}
      </View>
    </View>
  );
}

/** One line of "All steps": its number (or a check), the title, a tag. */
export function StepRow({
  index,
  action,
  status,
  isNext,
  last,
  onPress,
}: {
  index: number;
  action: GuidanceAction;
  status: ActionStatus;
  isNext: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { locale, rtl } = useLanguage();
  const { palette } = usePalette();
  const done = status === "completed";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${index}. ${action.title}, ${t(`guidance.statuses.${status}`)}`}
      onPress={onPress}
      className={`min-h-[56px] flex-row items-center gap-3 px-3.5 py-3 active:bg-select dark:active:bg-select-dark ${
        last ? "" : "border-b border-line dark:border-line-dark"
      }`}
    >
      <StatusChange value={done ? "done" : isNext ? "next" : "todo"}>
      <View
        className={`h-7 w-7 items-center justify-center rounded-full ${
          done
            ? "bg-success dark:bg-success-dark"
            : isNext
              ? "bg-electric dark:bg-electric-dark"
              : "border border-line dark:border-line-dark"
        }`}
      >
        {done ? (
          <SymbolView name={{ ios: "checkmark", android: "check" }} size={13} tintColor={palette.onElectric} />
        ) : (
          <AppText
            weight="bold"
            className={`text-[13px] ${
              isNext ? "text-on-electric dark:text-on-electric-dark" : "text-muted dark:text-muted-dark"
            }`}
          >
            {new Intl.NumberFormat(locale).format(index)}
          </AppText>
        )}
      </View>
      </StatusChange>
      <ContentText
        weight={isNext ? "semibold" : "regular"}
        numberOfLines={2}
        className={`flex-1 text-[15px] leading-[21px] ${
          done ? "text-muted line-through dark:text-muted-dark" : "text-ink dark:text-ink-dark"
        }`}
      >
        {action.title}
      </ContentText>
      {!done && action.priority === "urgent" ? (
        <View className="rounded-full border border-danger px-2 py-0.5 dark:border-danger-dark">
          <AppText weight="semibold" className="text-[11px] text-danger dark:text-danger-dark">
            {t("guidance.groups.urgent")}
          </AppText>
        </View>
      ) : null}
      <ChevronForwardIcon size={15} color={palette.muted} rtl={rtl} />
    </Pressable>
  );
}

/** A card that opens another screen: questions, "About this plan". */
export function LinkCard({
  icon,
  title,
  body,
  onPress,
  quiet = false,
}: {
  icon: Parameters<typeof SymbolView>[0]["name"];
  title: string;
  body: string;
  onPress: () => void;
  quiet?: boolean;
}) {
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      onPress={onPress}
      className={`mt-3 flex-row items-center gap-3 rounded-[16px] px-4 py-3.5 active:opacity-80 ${
        quiet
          ? "border border-line dark:border-line-dark"
          : "bg-select dark:bg-select-dark"
      }`}
    >
      <SymbolView name={icon} size={20} tintColor={quiet ? palette.muted : palette.electric} />
      <View className="flex-1 gap-0.5">
        <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
          {title}
        </AppText>
        <AppText className="text-[13px] leading-[18px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {body}
        </AppText>
      </View>
      <ChevronForwardIcon size={16} color={palette.muted} rtl={rtl} />
    </Pressable>
  );
}
