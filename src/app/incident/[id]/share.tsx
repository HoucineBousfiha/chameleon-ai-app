// Share the AI report (bottom sheet from the report's Share button): export
// it as a PDF to the system share sheet, or email the PDF (Resend) to the
// person's own address or to someone else. The PDF is made on this device
// from the report and the original evidence.
import { useAuth, useUser } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, TextInput, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Pulse, Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { useIncident } from "@/lib/incidents/repository";
import { useIncidentAnalysis } from "@/lib/reports/api";
import {
  createReportPdf,
  emailPdf,
  ExportUnavailable,
  sharePdf,
  type ReportPdf,
} from "@/lib/reports/pdf/export";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function Option({
  icon,
  title,
  hint,
  busy,
  expanded,
  disabled,
  onPress,
}: {
  icon: SymbolViewProps["name"];
  title: string;
  hint: string;
  busy?: string | null;
  expanded?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      accessibilityState={{ busy: !!busy, disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-[16px] border border-line bg-canvas p-3.5 active:opacity-80 dark:border-line-dark dark:bg-canvas-dark"
    >
      <Pulse active={!!busy}>
        <View className="h-11 w-11 items-center justify-center rounded-[12px] bg-select dark:bg-select-dark">
          <SymbolView name={icon} size={20} tintColor={palette.electric} />
        </View>
      </Pulse>
      <View className="flex-1">
        <AppText
          weight="semibold"
          className="text-[16px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {title}
        </AppText>
        <AppText
          className="mt-0.5 text-[13px] leading-[18px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {busy ?? hint}
        </AppText>
      </View>
      <View
        style={{
          transform: [
            { rotate: expanded ? (rtl ? "-90deg" : "90deg") : "0deg" },
          ],
        }}
      >
        <ChevronForwardIcon size={14} color={palette.muted} rtl={rtl} />
      </View>
    </Pressable>
  );
}

function Choice({
  selected,
  label,
  detail,
  onPress,
}: {
  selected: boolean;
  label: string;
  detail?: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className="flex-row items-center gap-3 py-2.5"
    >
      <View
        className={`h-5 w-5 items-center justify-center rounded-full border-2 ${
          selected
            ? "border-electric dark:border-electric-dark"
            : "border-control dark:border-control-dark"
        }`}
      >
        {selected ? (
          <View className="h-2.5 w-2.5 rounded-full bg-electric dark:bg-electric-dark" />
        ) : null}
      </View>
      <View className="flex-1">
        <AppText
          weight="medium"
          className="text-[15px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {label}
        </AppText>
        {detail ? (
          <AppText
            numberOfLines={1}
            className="text-[13px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {detail}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function ShareReportSheet() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
  const { language, script, rtl } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { incident } = useIncident(id);
  const { state, refresh } = useIncidentAnalysis(id);
  const { getToken } = useAuth();
  const { user } = useUser();
  const ownEmail = user?.primaryEmailAddress?.emailAddress ?? null;

  const [busy, setBusy] = useState<"export" | "email" | null>(null);
  const [phase, setPhase] = useState<"preparing" | "sending">("preparing");
  const [emailOpen, setEmailOpen] = useState(false);
  const [toSelf, setToSelf] = useState(true);
  const [address, setAddress] = useState("");
  const [addressError, setAddressError] = useState<string | null>(null);
  // One PDF per visit: exporting then emailing doesn't render it twice.
  const [pdf, setPdf] = useState<ReportPdf | null>(null);

  const report = state.kind === "loaded" ? state.view.report : null;

  const makePdf = async () => {
    if (pdf) return pdf;
    if (!report || !incident) throw new Error("No report");
    const created = await createReportPdf({ report, incident, t, language });
    setPdf(created);
    return created;
  };

  const exportPdf = async () => {
    setBusy("export");
    setPhase("preparing");
    try {
      const file = await makePdf();
      // The system share sheet is the feedback: no toast.
      await sharePdf(file, t("report.share.title"));
    } catch (error) {
      if (error instanceof ExportUnavailable) {
        showToast(t("report.share.needsUpdate"), "error");
      } else {
        Sentry.captureException(error, { tags: { feature: "report-pdf" } });
        showToast(t("report.share.pdfFailed"), "error");
      }
    } finally {
      setBusy(null);
    }
  };

  const sendEmail = async () => {
    const to = toSelf ? "self" : address.trim();
    if (!toSelf && !EMAIL.test(to)) {
      setAddressError(t("report.share.invalidEmail"));
      return;
    }
    setAddressError(null);
    setBusy("email");
    setPhase("preparing");
    try {
      const file = await makePdf();
      setPhase("sending");
      const outcome = await emailPdf(() => getToken(), id, file, to);
      if (outcome.kind === "sent") {
        showToast(t("report.share.sent", { email: outcome.to }));
        router.back();
      } else if (outcome.kind === "signed-out") {
        router.push("/sign-in");
      } else {
        showToast(
          t(
            outcome.reason === "rate_limited"
              ? "report.share.rateLimited"
              : outcome.reason === "invalid_email"
                ? "report.share.invalidEmail"
                : outcome.reason === "no_account_email"
                  ? "report.share.noAccountEmail"
                  : "report.share.emailFailed",
          ),
          "error",
        );
      }
    } catch (error) {
      if (error instanceof ExportUnavailable) {
        showToast(t("report.share.needsUpdate"), "error");
      } else {
        Sentry.captureException(error, { tags: { feature: "report-email" } });
        showToast(t("report.share.pdfFailed"), "error");
      }
    } finally {
      setBusy(null);
    }
  };

  const busyLabel =
    phase === "sending"
      ? t("report.share.sending")
      : t("report.share.preparing");

  return (
    // Android shows sheets in their own window: gestures need their own root.
    // Explicit style: the default flex: 1 would break fitToContents.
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
          className="mt-6 text-[24px] leading-[30px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left", letterSpacing: -0.4 }}
        >
          {t("report.share.title")}
        </AppText>
        <AppText
          className="mt-1 text-[14px] leading-[20px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t("report.share.subtitle")}
        </AppText>

        {(!report || !incident) && state.kind !== "loading" ? (
          // Not loaded and not loading (offline, server error, signed out):
          // say so, never a skeleton forever.
          <View className="mt-5 gap-3 rounded-[16px] border border-line px-4 py-4 dark:border-line-dark">
            <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
              {t("report.status.unavailableTitle")}
            </AppText>
            <AppText className="text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
              {t("report.status.unavailableBody")}
            </AppText>
            <PrimaryButton label={t("report.status.retry")} onPress={refresh} />
          </View>
        ) : !report || !incident ? (
          <View className="mt-5 gap-3">
            <SkeletonScreen>
              <View className="gap-3">
                <Skeleton height={72} radius={16} />
                <Skeleton height={72} radius={16} />
              </View>
            </SkeletonScreen>
          </View>
        ) : (
          <View className="mt-5 gap-3">
            <Option
              icon={{ ios: "doc.richtext", android: "picture_as_pdf" }}
              title={t("report.share.export")}
              hint={t("report.share.exportHint")}
              busy={busy === "export" ? busyLabel : null}
              disabled={busy !== null}
              onPress={() => void exportPdf()}
            />
            <Option
              icon={{ ios: "envelope", android: "mail" }}
              title={t("report.share.email")}
              hint={t("report.share.emailHint")}
              expanded={emailOpen}
              disabled={busy !== null}
              onPress={() => setEmailOpen((open) => !open)}
            />

            {emailOpen ? (
              <View className="rounded-[16px] border border-line px-3.5 pb-3.5 pt-1.5 dark:border-line-dark">
                <View accessibilityRole="radiogroup">
                  <Choice
                    selected={toSelf}
                    label={t("report.share.toMe")}
                    detail={ownEmail}
                    onPress={() => setToSelf(true)}
                  />
                  <Choice
                    selected={!toSelf}
                    label={t("report.share.toOther")}
                    onPress={() => setToSelf(false)}
                  />
                </View>
                {!toSelf ? (
                  <View className="mt-1">
                    <TextInput
                      accessibilityLabel={t("report.share.emailLabel")}
                      value={address}
                      onChangeText={(text) => {
                        setAddress(text);
                        if (addressError) setAddressError(null);
                      }}
                      placeholder={t("report.share.emailPlaceholder")}
                      placeholderTextColor={palette.muted}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      textContentType="emailAddress"
                      returnKeyType="send"
                      onSubmitEditing={() => void sendEmail()}
                      autoFocus
                      className={`h-[50px] rounded-[14px] border bg-canvas px-3.5 text-[16px] text-ink dark:bg-canvas-dark dark:text-ink-dark ${
                        addressError
                          ? "border-danger dark:border-danger-dark"
                          : "border-line dark:border-line-dark"
                      }`}
                      style={{
                        fontFamily: fontFamily(script, "regular"),
                        textAlign: rtl ? "right" : "left",
                        writingDirection: "ltr",
                      }}
                    />
                    {addressError ? (
                      <AppText
                        accessibilityLiveRegion="polite"
                        className="mt-1.5 px-1 text-[13px] text-danger dark:text-danger-dark"
                        style={{ textAlign: "left" }}
                      >
                        {addressError}
                      </AppText>
                    ) : null}
                    <AppText
                      className="mt-2 px-1 text-[12px] leading-[17px] text-muted dark:text-muted-dark"
                      style={{ textAlign: "left" }}
                    >
                      {t("report.share.privacy")}
                    </AppText>
                  </View>
                ) : null}
                <View className="mt-3">
                  <PrimaryButton
                    label={
                      busy === "email" ? busyLabel : t("report.share.send")
                    }
                    onPress={() => void sendEmail()}
                    busy={busy === "email"}
                    disabled={busy === "export"}
                  />
                </View>
              </View>
            ) : null}
          </View>
        )}
      </View>
    </GestureHandlerRootView>
  );
}
