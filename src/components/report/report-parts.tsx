import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { createContext, useContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Pulse } from "@/components/ui/skeleton";
import { LANGUAGES, type AppLanguage } from "@/i18n/languages";
import { usePalette } from "@/theme/use-palette";

// Building blocks of the report screen. Labels follow the app language;
// generated text follows the report's own language (its script and
// direction), which can differ if the person switched language since.

const ReportLanguage = createContext<AppLanguage>("en");
export const ReportLanguageProvider = ReportLanguage.Provider;

/** Text written by the analysis, in the report's language. */
export function ContentText({
  children,
  className,
  weight,
  selectable,
  numberOfLines,
}: {
  children: ReactNode;
  className: string;
  weight?: "regular" | "medium" | "semibold";
  selectable?: boolean;
  numberOfLines?: number;
}) {
  const language = useContext(ReportLanguage);
  const { script, rtl } = LANGUAGES[language];
  return (
    <AppText
      script={script}
      weight={weight}
      selectable={selectable}
      numberOfLines={numberOfLines}
      className={className}
      style={{ textAlign: "left", writingDirection: rtl ? "rtl" : "ltr" }}
    >
      {children}
    </AppText>
  );
}

/** Text as spoken or written in the evidence: its own direction. */
export function SourceText({
  children,
  className,
}: {
  children: string;
  className: string;
}) {
  return (
    <AppText
      selectable
      className={className}
      // Arabic, French or English: let the text decide its direction.
      style={{ textAlign: "left", writingDirection: "auto" }}
    >
      {children}
    </AppText>
  );
}

export { PageSection as Section } from "@/components/ui/page-section";

/** One item inside a Section; later items sit under a faint divider. */
export function Row({
  first,
  children,
}: {
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <View
      className={
        first
          ? "gap-1.5 py-2.5"
          : "gap-1.5 border-t border-line py-2.5 dark:border-line-dark"
      }
    >
      {children}
    </View>
  );
}

export type BadgeTone = "observed" | "interpretation" | "neutral" | "warning";

const BADGE_CLASSES: Record<BadgeTone, { box: string; text: string }> = {
  observed: {
    box: "bg-select dark:bg-select-dark",
    text: "text-electric dark:text-electric-dark",
  },
  interpretation: {
    box: "border border-line dark:border-line-dark",
    text: "text-muted dark:text-muted-dark",
  },
  neutral: {
    box: "bg-canvas dark:bg-canvas-dark",
    text: "text-muted dark:text-muted-dark",
  },
  warning: {
    box: "bg-canvas dark:bg-canvas-dark",
    text: "text-danger dark:text-danger-dark",
  },
};

export function Badge({ label, tone }: { label: string; tone: BadgeTone }) {
  const classes = BADGE_CLASSES[tone];
  return (
    <View className={`self-start rounded-full px-2.5 py-0.5 ${classes.box}`}>
      <AppText weight="semibold" className={`text-[12px] ${classes.text}`}>
        {label}
      </AppText>
    </View>
  );
}

export function BulletList({ items }: { items: string[] }) {
  return (
    <>
      {items.map((item, i) => (
        <Row key={i} first={i === 0}>
          <View className="flex-row gap-2.5">
            <AppText className="text-[15px] text-muted dark:text-muted-dark">
              •
            </AppText>
            <View className="flex-1">
              <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                {item}
              </ContentText>
            </View>
          </View>
        </Row>
      ))}
    </>
  );
}

/** A small text button, e.g. "Open Video 1". */
export function LinkButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: SymbolViewProps["name"];
  onPress: () => void;
}) {
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      className="mt-0.5 flex-row items-center gap-1.5 self-start active:opacity-60"
    >
      <SymbolView name={icon} size={15} tintColor={palette.electric} />
      <AppText
        weight="semibold"
        className="text-[14px] text-electric dark:text-electric-dark"
      >
        {label}
      </AppText>
    </Pressable>
  );
}

/** A full-width state message: processing, failed, not sent, signed out. */
export function StatusPanel({
  icon,
  title,
  body,
  detail,
  busy,
  tone = "neutral",
  action,
  note,
}: {
  icon: SymbolViewProps["name"];
  title: string;
  body?: string;
  detail?: string | null;
  busy?: boolean;
  tone?: "neutral" | "danger";
  action?: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean };
  /** Under the button: what the action costs, for instance. */
  note?: { text: string; onPress?: () => void } | null;
}) {
  const { palette } = usePalette();
  return (
    <View className="mt-4 items-center rounded-[20px] border border-line bg-sheet px-5 py-6 dark:border-line-dark dark:bg-sheet-dark">
      <Pulse active={!!busy}>
        <SymbolView
          name={icon}
          size={28}
          tintColor={tone === "danger" ? palette.danger : palette.electric}
        />
      </Pulse>
      <AppText
        weight="semibold"
        accessibilityRole="header"
        className="mt-3 text-center text-[17px] text-ink dark:text-ink-dark"
      >
        {title}
      </AppText>
      {detail ? (
        <AppText className="mt-1.5 text-center text-[15px] text-ink dark:text-ink-dark">
          {detail}
        </AppText>
      ) : null}
      {body ? (
        <AppText className="mt-1.5 text-center text-[14px] leading-[20px] text-muted dark:text-muted-dark">
          {body}
        </AppText>
      ) : null}
      {action ? (
        <View className="mt-4 self-stretch">
          <PrimaryButton
            label={action.label}
            onPress={action.onPress}
            disabled={action.disabled}
            busy={action.busy}
          />
          {note ? <CostNote text={note.text} onPress={note.onPress} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * What a paid action costs, under its button. Tapping it explains credits
 * (the "How credits work" screen) when `onPress` is given.
 */
export function CostNote({ text, onPress }: { text: string; onPress?: () => void }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  if (!onPress) {
    return (
      <AppText className="mt-2 text-center text-[13px] text-muted dark:text-muted-dark">{text}</AppText>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}. ${t("billing.explain.open")}`}
      hitSlop={6}
      onPress={onPress}
      className="mt-2 flex-row items-center justify-center gap-1 self-center active:opacity-60"
    >
      <AppText className="text-center text-[13px] text-muted dark:text-muted-dark">{text}</AppText>
      <SymbolView name={{ ios: "info.circle", android: "info" }} size={13} tintColor={palette.muted} />
    </Pressable>
  );
}
