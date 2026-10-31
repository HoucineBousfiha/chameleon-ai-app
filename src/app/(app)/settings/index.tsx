import { useAuth, useUser } from "@clerk/expo";
import Constants from "expo-constants";
import { router, useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Platform, ScrollView, Switch, View } from "react-native";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { AppearancePicker } from "@/components/settings/appearance-picker";
import { RegionSection } from "@/components/settings/region-section";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { AppText } from "@/components/ui/app-text";
import { CountBadge } from "@/components/ui/count-badge";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { websitePage, type WebsitePage } from "@/lib/legal";
import { exportMyData, shareExport } from "@/lib/account/export-data";
import { useReadyEmails } from "@/lib/account/preferences";
import { useGetToken } from "@/lib/auth/use-get-token";
import { trackAppearanceChanged } from "@/lib/events/settings";
import { resetOnboarding } from "@/lib/launch/launch-flow";
import { canDetectConnectionType } from "@/lib/network";
import { useUnreadCount } from "@/lib/notifications/inbox";
import {
  changeNotifications,
  pushPermission,
  registerForPush,
  type PushPermission,
} from "@/lib/push/notifications";
import { openStoreReview, storePage } from "@/lib/review/store-link";
import { showToast } from "@/lib/toast";
import { setWifiOnlyVideo, useWifiOnlyVideo } from "@/lib/upload-preferences";
import { usePalette } from "@/theme/use-palette";
import {
  setAppearance,
  useAppearance,
  type AppearanceSetting,
} from "@/theme/appearance";

// Only settings that work end to end live here.
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { endonym } = useLanguage();
  const appearance = useAppearance();

  const version = Constants.expoConfig?.version ?? "–";

  const changeAppearance = (next: AppearanceSetting) => {
    trackAppearanceChanged(appearance, next);
    setAppearance(next);
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      {/* Settings is a tab, so "back" returns to the Home tab. */}
      <ScreenHeader
        title={t("settings.title")}
        onBack={() => router.navigate("/")}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 32,
        }}
      >
        <SettingsSection title={t("settings.preferences")}>
          <SettingsRow
            icon={{ ios: "globe", android: "language" }}
            label={t("settings.language")}
            value={endonym}
            onPress={() => router.push("/settings/language")}
          />
          <View className="pb-4">
            <SettingsRow
              icon={{ ios: "circle.lefthalf.filled", android: "contrast" }}
              label={t("settings.appearance")}
            />
            <View className="px-4">
              <AppearancePicker
                value={appearance}
                onChange={changeAppearance}
              />
            </View>
          </View>
        </SettingsSection>

        <NotificationsSection />

        <RegionSection editable />

        <SettingsSection title={t("emergencyNumbers.section")}>
          <SettingsRow
            icon={{ ios: "phone.fill", android: "call" }}
            label={t("emergencyNumbers.title")}
            onPress={() => router.push("/settings/emergency")}
          />
        </SettingsSection>

        <UploadsSection />

        <SettingsSection
          title={t("settings.privacy")}
          footer={t("dataExport.footer")}
        >
          <SettingsRow
            icon={{ ios: "lock.shield.fill", android: "shield_lock" }}
            label={t("vault.title")}
            onPress={() => router.push("/settings/protection")}
          />
          <DownloadDataRow />
        </SettingsSection>

        <SettingsSection title={t("settings.help")}>
          <SettingsRow
            icon={{ ios: "questionmark.circle.fill", android: "help" }}
            label={t("help.row")}
            onPress={() => router.push("/settings/help")}
          />
          <SettingsRow
            icon={{ ios: "play.circle.fill", android: "play_circle" }}
            label={t("settings.demo")}
            onPress={() => router.push("/demo")}
          />
          {/* Only once the app is in this platform's store. */}
          {storePage() ? (
            <SettingsRow
              icon={{ ios: "star.fill", android: "star" }}
              label={t("rateApp.row")}
              onPress={() =>
                void openStoreReview().then(
                  (opened) => opened || showToast(t("rateApp.failed"), "error"),
                )
              }
            />
          ) : null}
          <SettingsRow
            icon={{ ios: "exclamationmark.bubble", android: "feedback" }}
            label={t("reportProblem.settingsRow")}
            onPress={() =>
              router.push({ pathname: "/report-problem", params: { target: "app" } })
            }
          />
          <WebsitePageRow
            page="contact"
            icon={{ ios: "envelope.fill", android: "mail" }}
            label={t("settings.legal.contact")}
          />
        </SettingsSection>

        <SettingsSection title={t("billing.title")}>
          <SettingsRow
            icon={{ ios: "sparkles", android: "auto_awesome" }}
            label={t("billing.row")}
            onPress={() => router.push("/settings/plan")}
          />
        </SettingsSection>

        <LegalSection />

        <AccountSection />

        {/* QA tool, development builds only. */}
        {__DEV__ ? (
          <SettingsSection title={t("settings.developer")}>
            <SettingsRow
              icon={{ ios: "arrow.counterclockwise", android: "restart_alt" }}
              label={t("settings.resetOnboarding")}
              onPress={resetOnboarding}
            />
          </SettingsSection>
        ) : null}

        <View className="items-center pt-2">
          <AppText
            weight="semibold"
            className="text-[13px] text-muted dark:text-muted-dark"
          >
            {t("brand.name")}
          </AppText>
          <AppText className="mt-0.5 text-[13px] text-muted dark:text-muted-dark">
            {t("settings.version", { version })}
          </AppText>
        </View>
      </ScrollView>
    </View>
  );
}

const NOTIFICATION_STATUS = {
  granted: "notifications.status.on",
  denied: "notifications.status.off",
  blocked: "notifications.status.off",
  undetermined: "notifications.status.notSet",
  unavailable: "notifications.status.unavailable",
} as const satisfies Record<PushPermission, string>;

/**
 * The inbox of notifications sent (signed in), with the unread count, and
 * whether this device gets "your report is ready" and security alerts.
 * Tapping the latter asks (if it still can) or opens the system settings;
 * the value is read again when the person comes back from them.
 */
/**
 * The website's legal pages, opened in the in-app browser in the app's
 * language. Hidden when the website isn't configured (src/lib/legal.ts).
 */
function LegalSection() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  if (!websitePage("terms", language)) return null;
  return (
    <SettingsSection title={t("settings.legal.title")}>
      <WebsitePageRow
        page="terms"
        icon={{ ios: "doc.text.fill", android: "description" }}
        label={t("settings.legal.terms")}
      />
      <WebsitePageRow
        page="privacy"
        icon={{ ios: "hand.raised.fill", android: "privacy_tip" }}
        label={t("settings.legal.privacy")}
      />
      <WebsitePageRow
        page="disclaimer"
        icon={{ ios: "exclamationmark.shield.fill", android: "gpp_maybe" }}
        label={t("settings.legal.disclaimer")}
      />
    </SettingsSection>
  );
}

/** One page of the website; nothing when there's no website to open. */
function WebsitePageRow({
  page,
  icon,
  label,
}: {
  page: WebsitePage;
  icon: ComponentProps<typeof SettingsRow>["icon"];
  label: string;
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const url = websitePage(page, language);
  if (!url) return null;
  return (
    <SettingsRow
      icon={icon}
      label={label}
      onPress={() =>
        void WebBrowser.openBrowserAsync(url).catch(() =>
          showToast(t("toast.pageFailed"), "error"),
        )
      }
    />
  );
}

function NotificationsSection() {
  const { t } = useTranslation();
  const { language, rtl } = useLanguage();
  const unread = useUnreadCount();
  const { isSignedIn } = useAuth();
  const getToken = useGetToken();
  const { palette } = usePalette();
  const emails = useReadyEmails(getToken, !!isSignedIn);
  const [permission, setPermission] = useState<PushPermission | null>(null);

  const read = useCallback(() => {
    void pushPermission().then(setPermission, () => setPermission("unavailable"));
  }, []);
  useFocusEffect(read);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") read();
    });
    return () => subscription.remove();
  }, [read]);

  const change = () =>
    void changeNotifications(t, () => {
      read();
      if (!isSignedIn) return showToast(t("toast.notificationsOn"));
      void registerForPush(() => getToken(), language).then(
        (token) => token && showToast(t("toast.notificationsOn")),
      );
    });

  const toggleEmails = (on: boolean) =>
    void emails.set(on).then((saved) => {
      if (!saved) showToast(t("toast.saveFailed"), "error");
    });

  const unavailable = permission === "unavailable";
  const footer = unavailable ? t("notifications.needsUpdate") : t("notifications.footer");
  return (
    <SettingsSection
      title={t("notifications.title")}
      footer={isSignedIn ? `${footer}\n\n${t("notifications.emailsFooter")}` : footer}
    >
      {isSignedIn ? (
        <SettingsRow
          icon={{ ios: "tray.full.fill", android: "inbox" }}
          label={t("notifications.inbox.row")}
          onPress={() => router.push("/settings/notifications")}
          trailing={
            <View className="flex-row items-center gap-1.5">
              <CountBadge count={unread} />
              <ChevronForwardIcon size={16} color={palette.muted} rtl={rtl} />
            </View>
          }
        />
      ) : null}
      <SettingsRow
        icon={{ ios: "bell.badge.fill", android: "notifications" }}
        label={t("notifications.row")}
        value={permission ? t(NOTIFICATION_STATUS[permission]) : undefined}
        onPress={permission && !unavailable ? change : undefined}
      />
      {isSignedIn && emails.state.kind !== "unavailable" ? (
        <SettingsRow
          icon={{ ios: "envelope.fill", android: "mail" }}
          label={t("notifications.emails")}
          trailing={
            emails.state.kind === "loading" ? (
              <SkeletonScreen>
                <Skeleton width={51} height={31} radius={16} />
              </SkeletonScreen>
            ) : (
              <Switch
                style={{ alignSelf: "center" }}
                accessibilityLabel={t("notifications.emails")}
                value={emails.state.on}
                onValueChange={toggleEmails}
                trackColor={{ true: palette.electric, false: palette.control }}
                thumbColor={Platform.OS === "android" ? palette.onElectric : undefined}
              />
            )
          }
        />
      ) : null}
    </SettingsSection>
  );
}

/**
 * "Download my data": a JSON file of everything the app holds about the
 * person (this device, and the account when signed in), to the share sheet.
 */
function DownloadDataRow() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const getToken = useGetToken();
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    const result = await exportMyData(getToken, language);
    setBusy(false);
    if (result.kind === "failed") {
      showToast(t("dataExport.failed"), "error");
      return;
    }
    try {
      await shareExport(result.file, t("dataExport.title"));
    } catch {
      showToast(t("dataExport.needsUpdate"), "error");
    }
  };

  return (
    <SettingsRow
      icon={{ ios: "square.and.arrow.down", android: "download" }}
      label={t("dataExport.title")}
      onPress={() => void download()}
      busy={busy}
    />
  );
}

/**
 * "Upload videos on Wi-Fi only": an incident with a video waits for Wi-Fi
 * before it's sent (photos and voice notes go on any connection).
 */
function UploadsSection() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const wifiOnly = useWifiOnlyVideo();
  return (
    <SettingsSection
      title={t("settings.uploads.title")}
      footer={
        canDetectConnectionType()
          ? t("settings.uploads.wifiOnlyHint")
          : t("settings.uploads.needsUpdate")
      }
    >
      <SettingsRow
        icon={{ ios: "wifi", android: "wifi" }}
        label={t("settings.uploads.wifiOnly")}
        trailing={
          <Switch
            style={{ alignSelf: "center" }}
            accessibilityLabel={t("settings.uploads.wifiOnly")}
            value={wifiOnly}
            onValueChange={setWifiOnlyVideo}
            trackColor={{ true: palette.electric, false: palette.control }}
            thumbColor={Platform.OS === "android" ? palette.onElectric : undefined}
          />
        }
      />
    </SettingsSection>
  );
}

/** Signed out: a way in. Signed in: who you are, and a way out. */
function AccountSection() {
  const { t } = useTranslation();
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();

  if (!isLoaded) return null;

  if (!isSignedIn) {
    return (
      <SettingsSection
        title={t("account.title")}
        footer={t("account.signInHint")}
      >
        <SettingsRow
          icon={{ ios: "person.crop.circle", android: "person" }}
          label={t("account.signIn")}
          onPress={() => router.push("/sign-in")}
        />
      </SettingsSection>
    );
  }

  return (
    <SettingsSection title={t("account.title")}>
      <SettingsRow
        icon={{ ios: "person.crop.circle.fill", android: "person" }}
        label={user?.fullName?.trim() || t("profile.title")}
        value={user?.primaryEmailAddress?.emailAddress}
        onPress={() => router.push("/profile")}
      />
    </SettingsSection>
  );
}
