import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import type { OccurredAtSource } from "@/lib/incidents/model";
import { formatFullDateTime } from "@/lib/incidents/presentation";
import { usePalette } from "@/theme/use-palette";

// When it happened. Taken from the evidence until the person sets it: the
// earliest dated photo or video. Gallery files without a date say nothing
// about it, so then it reads "Add when it happened". What the person sets
// is their account (sent as such, never as a capture time) and new
// evidence doesn't move it; "Use the time from my evidence" gives it back.
//
// iOS: tapping opens the native calendar and time picker in place (Done
// folds it). Android: the system date dialog, then the time dialog.

/** Before this, a date is a typo, not an incident someone is recording. */
const EARLIEST = new Date(2000, 0, 1);

type AndroidStep = "date" | "time" | null;

export function OccurredAtRow({
  occurredAt,
  source,
  hasDatedEvidence,
  onChange,
}: {
  occurredAt: string;
  source: OccurredAtSource;
  /** A photo or video whose time says when it was taken. */
  hasDatedEvidence: boolean;
  /** An ISO time set by the person, or null to use the evidence's. */
  onChange: (occurredAt: string | null) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { palette, scheme } = usePalette();
  const { locale, rtl } = useLanguage();
  const [open, setOpen] = useState(false);
  const [androidStep, setAndroidStep] = useState<AndroidStep>(null);
  // Android: the day chosen in the first dialog, waiting for its time.
  const [pendingDate, setPendingDate] = useState<Date | null>(null);

  const known = source === "person" || hasDatedEvidence;
  const value = new Date(occurredAt);
  const now = new Date();

  const primary = known
    ? formatFullDateTime(occurredAt, locale)
    : t("details.time.add");
  const secondary =
    source === "person"
      ? t("details.time.byYou")
      : hasDatedEvidence
        ? t("details.time.fromEvidence")
        : t("details.time.undated");

  const save = (date: Date) => {
    // Never in the future: a clock a little ahead is still "now".
    const clamped = date.getTime() > Date.now() ? new Date() : date;
    void onChange(clamped.toISOString());
  };

  const onPress = () => {
    if (Platform.OS === "android") {
      setPendingDate(null);
      setAndroidStep("date");
    } else {
      setOpen((current) => !current);
    }
  };

  return (
    <View>
      <View className="overflow-hidden rounded-[16px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t("details.time.title")}, ${primary}, ${secondary}`}
          accessibilityState={{
            expanded: Platform.OS === "ios" ? open : undefined,
          }}
          onPress={onPress}
          className="flex-row items-center gap-3 p-3.5 active:opacity-80"
        >
          <SymbolView
            name={{ ios: "clock", android: "schedule" }}
            size={20}
            tintColor={palette.electric}
          />
          <View className="flex-1">
            <AppText
              className="text-[13px] text-muted dark:text-muted-dark"
              style={{ textAlign: "left" }}
            >
              {secondary}
            </AppText>
            <AppText
              weight="semibold"
              numberOfLines={2}
              className={`mt-0.5 text-[15px] ${
                known
                  ? "text-ink dark:text-ink-dark"
                  : "text-electric dark:text-electric-dark"
              }`}
              style={{ textAlign: "left" }}
            >
              {primary}
            </AppText>
          </View>
          <ChevronForwardIcon size={16} color={palette.muted} rtl={rtl} />
        </Pressable>

        {Platform.OS === "ios" && open ? (
          <View className="border-t border-line px-2 pb-2 dark:border-line-dark">
            <DateTimePicker
              value={value}
              mode="datetime"
              display="inline"
              minimumDate={EARLIEST}
              maximumDate={now}
              accentColor={palette.electric}
              themeVariant={scheme}
              locale={locale.replace("-", "_")}
              onValueChange={(_, date) => save(date)}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => setOpen(false)}
              hitSlop={8}
              className="self-end px-3 py-2"
            >
              <AppText
                weight="semibold"
                className="text-[15px] text-electric dark:text-electric-dark"
              >
                {t("details.time.done")}
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </View>

      {source === "person" && hasDatedEvidence ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setOpen(false);
            void onChange(null);
          }}
          hitSlop={8}
          className="mt-2 self-start px-1 py-1"
        >
          <AppText className="text-[14px] text-electric dark:text-electric-dark">
            {t("details.time.useEvidence")}
          </AppText>
        </Pressable>
      ) : null}

      {/* The dialogs open when mounted; each is unmounted once answered. */}
      {androidStep === "date" ? (
        <DateTimePicker
          value={value}
          mode="date"
          minimumDate={EARLIEST}
          maximumDate={now}
          accentColor={palette.electric}
          themeVariant={scheme}
          positiveButton={{ label: t("common.ok") }}
          negativeButton={{ label: t("common.cancel") }}
          onValueChange={(_, date) => {
            setPendingDate(date);
            setAndroidStep("time");
          }}
          onDismiss={() => setAndroidStep(null)}
        />
      ) : null}
      {androidStep === "time" && pendingDate ? (
        <DateTimePicker
          value={pendingDate}
          mode="time"
          is24Hour={uses24Hour(locale)}
          accentColor={palette.electric}
          themeVariant={scheme}
          positiveButton={{ label: t("common.ok") }}
          negativeButton={{ label: t("common.cancel") }}
          onValueChange={(_, date) => {
            setAndroidStep(null);
            save(date);
          }}
          // The day was chosen: keep it, with the time it already had.
          onDismiss={() => {
            setAndroidStep(null);
            save(pendingDate);
          }}
        />
      ) : null}
    </View>
  );
}

/** Whether the language writes times on a 24-hour clock (French, Arabic). */
function uses24Hour(locale: string) {
  const parts = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
  }).formatToParts(new Date(2026, 0, 1, 15));
  return !parts.some((p) => p.type === "dayPeriod");
}
