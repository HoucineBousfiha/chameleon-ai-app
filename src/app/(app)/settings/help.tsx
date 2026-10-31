import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

const QUESTIONS = [
  "q1",
  "q2",
  "q3",
  "q4",
  "q5",
  "q6",
  "q7",
  "q8",
  "q9",
] as const;

/**
 * Settings → Help & FAQ: short answers to what people ask most (privacy,
 * a lost device, what the AI does, source statuses, offline, sharing,
 * emergency calls, notifications, deleting data). One open at a time.
 */
export default function HelpScreen() {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("help.title")} onBack={() => router.back()} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 40,
        }}
      >
        <AppText
          className="mb-4 text-[15px] leading-[21px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t("help.intro")}
        </AppText>
        <View className="overflow-hidden rounded-[16px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
          {QUESTIONS.map((q, i) => (
            <Question
              key={q}
              question={t(`help.items.${q}.q`)}
              answer={t(`help.items.${q}.a`)}
              open={open === q}
              last={i === QUESTIONS.length - 1}
              onToggle={() => setOpen((current) => (current === q ? null : q))}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function Question({
  question,
  answer,
  open,
  last,
  onToggle,
}: {
  question: string;
  answer: string;
  open: boolean;
  last: boolean;
  onToggle: () => void;
}) {
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  return (
    <View className={last ? "" : "border-b border-line dark:border-line-dark"}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        className="min-h-[54px] flex-row items-center gap-3 px-4 py-3 active:bg-select dark:active:bg-select-dark"
      >
        <AppText
          weight="semibold"
          className="flex-1 text-[16px] leading-[22px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {question}
        </AppText>
        {/* Points down when open (a quarter turn, mirrored in RTL). */}
        <View
          style={{
            transform: [{ rotate: open ? (rtl ? "-90deg" : "90deg") : "0deg" }],
          }}
        >
          <ChevronForwardIcon size={15} color={palette.muted} rtl={rtl} />
        </View>
      </Pressable>
      {open ? (
        <Animated.View entering={FadeIn.duration(180)} className="px-4 pb-4">
          <AppText
            className="text-[15px] leading-[22px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {answer}
          </AppText>
        </Animated.View>
      ) : null}
    </View>
  );
}
