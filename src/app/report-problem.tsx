import { useAuth, useUser } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, Switch, TextInput, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useLanguage } from "@/i18n";
import {
  isReportTarget,
  MAX_MESSAGE,
  REASONS,
  sendReport,
  type ReportReason,
  type ReportRefs,
} from "@/lib/feedback/report";
import { showToast } from "@/lib/toast";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

// "Report a problem" for one thing in the app (src/lib/feedback/report.ts):
// pick a reason, optionally say more, optionally let us reply. Sent as
// Sentry user feedback, without any incident content.
export default function ReportProblemSheet() {
  const { t } = useTranslation();
  const { script, rtl } = useLanguage();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const params = useLocalSearchParams<Record<string, string>>();
  const target = isReportTarget(params.target) ? params.target : "app";
  const reasons = REASONS[target] as readonly ReportReason[];
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState(false);

  const email = isSignedIn
    ? (user?.primaryEmailAddress?.emailAddress ?? null)
    : null;
  const refs: ReportRefs = {
    incidentId: params.incidentId,
    version: params.version,
    documentKind: params.documentKind,
    placeId: params.placeId,
    provider: params.provider,
    country: params.country,
  };
  // "Other" needs a few words to be useful.
  const ready =
    reason !== null && (reason !== "other" || message.trim().length >= 3);

  const send = () => {
    if (!reason || !ready) return;
    const sent = sendReport({
      target,
      reason,
      message,
      email: reply ? email : null,
      refs,
    });
    if (!sent) {
      showToast(t("reportProblem.failed"), "error");
      return;
    }
    showToast(t("reportProblem.sent"));
    router.back();
  };

  return (
    // Android shows form sheets in their own window, so gestures need their own root here.
    <GestureHandlerRootView style={{ flexGrow: 0 }}>
      <View
        className="bg-sheet px-6 dark:bg-sheet-dark"
        style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
      >
        {Platform.OS === "android" ? (
          <View className="mt-3 h-1 w-10 self-center rounded-full bg-control dark:bg-control-dark" />
        ) : null}

        <AppText
          weight="extrabold"
          accessibilityRole="header"
          className="mt-6 text-[22px] leading-[28px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {t(`reportProblem.title.${target}`)}
        </AppText>
        <AppText
          className="mt-1.5 text-[14px] leading-[20px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t("reportProblem.privacy")}
        </AppText>

        <View
          className="mt-4 flex-row flex-wrap gap-2"
          accessibilityRole="radiogroup"
        >
          {reasons.map((r) => {
            const selected = r === reason;
            return (
              <Pressable
                key={r}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setReason(r)}
                className={`rounded-full border px-3.5 py-2 ${
                  selected
                    ? "border-electric bg-select dark:border-electric-dark dark:bg-select-dark"
                    : "border-line bg-canvas dark:border-line-dark dark:bg-canvas-dark"
                }`}
              >
                <AppText
                  weight={selected ? "semibold" : "regular"}
                  className={`text-[14px] ${selected ? "text-electric dark:text-electric-dark" : "text-ink dark:text-ink-dark"}`}
                >
                  {t(`reportProblem.reasons.${r}`)}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          accessibilityLabel={t("reportProblem.messageLabel")}
          value={message}
          onChangeText={setMessage}
          placeholder={
            reason === "other"
              ? t("reportProblem.messageRequired")
              : t("reportProblem.messagePlaceholder")
          }
          placeholderTextColor={palette.muted}
          multiline
          maxLength={MAX_MESSAGE}
          textAlignVertical="top"
          className="mt-4 min-h-[96px] rounded-[14px] border border-line bg-canvas px-3.5 py-3 text-[15px] leading-[21px] text-ink dark:border-line-dark dark:bg-canvas-dark dark:text-ink-dark"
          style={{
            fontFamily: fontFamily(script, "regular"),
            textAlign: rtl ? "right" : "left",
          }}
        />

        {email ? (
          <View className="mt-3 flex-row items-center gap-3">
            <View className="flex-1">
              <AppText
                weight="semibold"
                className="text-[15px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {t("reportProblem.reply")}
              </AppText>
              <AppText
                numberOfLines={1}
                className="text-[13px] text-muted dark:text-muted-dark"
                style={{ textAlign: "left" }}
              >
                {email}
              </AppText>
            </View>
            <Switch
              style={{ alignSelf: "center" }}
              accessibilityLabel={t("reportProblem.reply")}
              value={reply}
              onValueChange={setReply}
              trackColor={{ true: palette.electric, false: palette.control }}
              thumbColor={
                Platform.OS === "android" ? palette.onElectric : undefined
              }
            />
          </View>
        ) : null}

        <View className="mt-5">
          <PrimaryButton
            label={t("reportProblem.send")}
            disabled={!ready}
            onPress={send}
          />
        </View>
      </View>
    </GestureHandlerRootView>
  );
}
