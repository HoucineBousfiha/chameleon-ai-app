import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Linking, Pressable, TextInput, View } from "react-native";

import { ContentText } from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { useRevealInput } from "@/components/ui/keyboard-aware";
import { Pulse } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import type { FollowUpQuestion } from "@/lib/reports/model";
import { dictationAvailable, useDictation } from "@/lib/speech/dictation";
import { showToast } from "@/lib/toast";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

const ANSWER_MAX_LENGTH = 500;

/**
 * "Complete your report": the report's few follow-up questions, each
 * optional. The answers are kept as the person's own information (beside
 * the report, not in it) and sent with "Update report". Three ways to
 * answer: tap one of the question's short choices (tap again to clear),
 * speak it (the mic: the device turns it into text, added to the field),
 * or type it. Whatever is in the field is the answer.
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
  const { language, script, rtl } = useLanguage();
  const dictation = useDictation(language);
  const [canDictate] = useState(dictationAvailable);
  // The question being answered by voice.
  const [speakingTo, setSpeakingTo] = useState<string | null>(null);

  const speak = async (questionId: string) => {
    if (dictation.listening) {
      dictation.stop();
      if (speakingTo === questionId) return;
    }
    // Spoken words are added after what's already there.
    const before = (drafts[questionId] ?? "").trim();
    setSpeakingTo(questionId);
    const failure = await dictation.start((spoken) =>
      onChange(
        questionId,
        (before ? `${before} ${spoken}` : spoken).slice(0, ANSWER_MAX_LENGTH),
      ),
    );
    if (!failure) return;
    setSpeakingTo(null);
    if (failure === "denied") {
      // A decision: open Settings or not (AGENTS.md rule 6).
      Alert.alert(
        t("report.questions.micDeniedTitle"),
        t("report.questions.micDeniedBody"),
        [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("common.openSettings"),
            onPress: () => void Linking.openSettings(),
          },
        ],
      );
    } else {
      showToast(t("report.questions.voiceFailed"), "error");
    }
  };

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
          {q.choices && q.choices.length > 0 ? (
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={t("report.questions.choicesLabel")}
              className="flex-row flex-wrap gap-2"
            >
              {q.choices.map((choice) => {
                const selected = (drafts[q.id] ?? "").trim() === choice;
                return (
                  <Pressable
                    key={choice}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => onChange(q.id, selected ? "" : choice)}
                    className={`rounded-full border px-3.5 py-2 active:opacity-80 ${
                      selected
                        ? "border-electric bg-electric dark:border-electric-dark dark:bg-electric-dark"
                        : "border-line bg-canvas dark:border-line-dark dark:bg-canvas-dark"
                    }`}
                  >
                    <ContentText
                      weight="semibold"
                      className={`text-[14px] ${
                        selected
                          ? "text-on-electric dark:text-on-electric-dark"
                          : "text-ink dark:text-ink-dark"
                      }`}
                    >
                      {choice}
                    </ContentText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <View className="flex-row items-start gap-2">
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
              className="min-h-[46px] flex-1 rounded-[12px] border border-line bg-canvas px-3 py-2.5 text-[15px] leading-[21px] text-ink dark:border-line-dark dark:bg-canvas-dark dark:text-ink-dark"
              style={{
                fontFamily: fontFamily(script, "regular"),
                textAlign: rtl ? "right" : "left",
                writingDirection: rtl ? "rtl" : "ltr",
              }}
            />
            {canDictate ? (
              <MicButton
                listening={dictation.listening && speakingTo === q.id}
                onPress={() => void speak(q.id)}
              />
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Speak the answer; while listening it pulses, and a tap stops it. */
function MicButton({
  listening,
  onPress,
}: {
  listening: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <Pulse active={listening}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          listening
            ? t("report.questions.stopVoice")
            : t("report.questions.answerByVoice")
        }
        accessibilityState={{ busy: listening }}
        onPress={onPress}
        hitSlop={4}
        className={`h-[46px] w-[46px] items-center justify-center rounded-[12px] border active:opacity-80 ${
          listening
            ? "border-electric bg-electric dark:border-electric-dark dark:bg-electric-dark"
            : "border-line bg-canvas dark:border-line-dark dark:bg-canvas-dark"
        }`}
      >
        <SymbolView
          name={
            listening
              ? { ios: "stop.fill", android: "stop" }
              : { ios: "mic.fill", android: "mic" }
          }
          size={18}
          tintColor={listening ? palette.onElectric : palette.electric}
        />
      </Pressable>
    </Pulse>
  );
}
