import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { TextInput, View } from "react-native";

import { ContentText } from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { useRevealInput } from "@/components/ui/keyboard-aware";
import { useLanguage } from "@/i18n";
import type { FollowUpQuestion } from "@/lib/reports/model";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

const ANSWER_MAX_LENGTH = 500;

/**
 * "Complete your report": the report's few follow-up questions, each
 * optional. The answers are kept as the person's own information (beside
 * the report, not in it) and sent with "Update report".
 */
export function FollowUpQuestions({
  questions,
  drafts,
  onChange,
}: {
  questions: FollowUpQuestion[];
  drafts: Record<string, string>;
  onChange: (questionId: string, answer: string) => void;
}) {
  const { t } = useTranslation();
  // Typing here keeps this field in view (above the keyboard and the bar).
  const reveal = useRevealInput();
  const { palette } = usePalette();
  const { script, rtl } = useLanguage();

  return (
    <View className="mt-3 gap-3">
      <AppText
        className="text-[13px] leading-[19px] text-muted dark:text-muted-dark"
        style={{ textAlign: "left" }}
      >
        {t("report.questions.hint")}
      </AppText>
      {questions.map((q) => (
        <View
          key={q.id}
          className="gap-2.5 rounded-[16px] border border-line bg-sheet p-3.5 dark:border-line-dark dark:bg-sheet-dark"
        >
          <View className="flex-row items-start gap-2.5">
            <View className="mt-0.5">
              <SymbolView
                name={{ ios: "bubble.left.fill", android: "chat_bubble" }}
                size={16}
                tintColor={palette.electric}
              />
            </View>
            <View className="flex-1">
              <ContentText
                weight="semibold"
                className="text-[15px] leading-[21px] text-ink dark:text-ink-dark"
              >
                {q.question}
              </ContentText>
            </View>
          </View>
          <TextInput
            accessibilityLabel={q.question}
            value={drafts[q.id] ?? ""}
            onFocus={reveal}
            onChangeText={(text) => {
              onChange(q.id, text);
              reveal();
            }}
            placeholder={t("report.questions.placeholder")}
            placeholderTextColor={palette.muted}
            maxLength={ANSWER_MAX_LENGTH}
            multiline
            textAlignVertical="top"
            className="min-h-[46px] rounded-[12px] border border-line bg-canvas px-3 py-2.5 text-[15px] leading-[21px] text-ink dark:border-line-dark dark:bg-canvas-dark dark:text-ink-dark"
            style={{
              fontFamily: fontFamily(script, "regular"),
              textAlign: rtl ? "right" : "left",
              writingDirection: rtl ? "rtl" : "ltr",
            }}
          />
        </View>
      ))}
    </View>
  );
}
