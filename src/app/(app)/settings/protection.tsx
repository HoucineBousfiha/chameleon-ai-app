// Settings → Evidence protection: how evidence is protected, in plain
// words, and the recovery passphrase that lets the person open it on a new
// device. Setting, changing and using the passphrase all happen on this
// device (Argon2id + AES-256-GCM); the server only ever stores the sealed
// result. Restoring brings back the incidents stored with the account.
import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { SettingsSection } from "@/components/settings/settings-section";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Pulse, Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { useGetToken } from "@/lib/auth/use-get-token";
import { goBack } from "@/lib/navigation";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";
import {
  removeBackup,
  restoreBackup,
  saveBackup,
  useBackupState,
} from "@/lib/vault/backup";
import { VaultError } from "@/lib/vault/format";
import { MIN_PASSPHRASE_LENGTH } from "@/lib/vault/keyring";
import {
  listMissingIncidents,
  restoreIncidents,
  type RestoreProgress,
} from "@/lib/vault/restore";
import type { RestorableIncident } from "@/lib/vault/restore-model";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

type Form = "set" | "restore" | null;

function Fact({ icon, text }: { icon: Parameters<typeof SymbolView>[0]["name"]; text: string }) {
  const { palette } = usePalette();
  return (
    <View className="flex-row items-start gap-3 py-2">
      <View className="mt-0.5">
        <SymbolView name={icon} size={18} tintColor={palette.electric} />
      </View>
      <AppText
        className="flex-1 text-[14px] leading-[20px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left" }}
      >
        {text}
      </AppText>
    </View>
  );
}

function PassphraseForm({
  mode,
  busy,
  progress,
  onSubmit,
  onCancel,
}: {
  mode: "set" | "restore";
  busy: boolean;
  progress: number;
  onSubmit: (passphrase: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { script, rtl, locale } = useLanguage();
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const inputStyle = {
    fontFamily: fontFamily(script, "regular"),
    textAlign: rtl ? ("right" as const) : ("left" as const),
  };
  const tooShort = passphrase.length > 0 && passphrase.length < MIN_PASSPHRASE_LENGTH;
  const mismatch = mode === "set" && confirm.length > 0 && confirm !== passphrase;
  const ready =
    passphrase.length >= MIN_PASSPHRASE_LENGTH && (mode === "restore" || confirm === passphrase);

  return (
    <View className="gap-3 px-4 pb-4 pt-2">
      {mode === "set" ? (
        <View className="flex-row items-start gap-2.5 rounded-[12px] border border-danger px-3 py-2.5 dark:border-danger-dark">
          <SymbolView
            name={{ ios: "exclamationmark.triangle.fill", android: "warning" }}
            size={16}
            tintColor={palette.danger}
          />
          <AppText className="flex-1 text-[13px] leading-[18px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {t("vault.passphrase.warning")}
          </AppText>
        </View>
      ) : null}
      <TextInput
        accessibilityLabel={t("vault.passphrase.label")}
        value={passphrase}
        onChangeText={setPassphrase}
        placeholder={t("vault.passphrase.placeholder", { count: MIN_PASSPHRASE_LENGTH })}
        placeholderTextColor={palette.muted}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        textContentType={mode === "set" ? "newPassword" : "password"}
        editable={!busy}
        className="h-12 rounded-[12px] border border-line bg-canvas px-3 text-[16px] text-ink dark:border-line-dark dark:bg-canvas-dark dark:text-ink-dark"
        style={inputStyle}
      />
      {mode === "set" ? (
        <TextInput
          accessibilityLabel={t("vault.passphrase.confirm")}
          value={confirm}
          onChangeText={setConfirm}
          placeholder={t("vault.passphrase.confirm")}
          placeholderTextColor={palette.muted}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
          editable={!busy}
          className="h-12 rounded-[12px] border border-line bg-canvas px-3 text-[16px] text-ink dark:border-line-dark dark:bg-canvas-dark dark:text-ink-dark"
          style={inputStyle}
        />
      ) : null}
      {tooShort || mismatch ? (
        <AppText className="text-[13px] text-danger dark:text-danger-dark" style={{ textAlign: "left" }}>
          {tooShort
            ? t("vault.passphrase.tooShort", { count: MIN_PASSPHRASE_LENGTH })
            : t("vault.passphrase.mismatch")}
        </AppText>
      ) : null}
      {busy ? (
        <View className="gap-1.5">
          <View className="h-1.5 overflow-hidden rounded-full bg-control dark:bg-control-dark">
            <View
              className="h-full rounded-full bg-electric dark:bg-electric-dark"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </View>
          <AppText className="text-[12px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {t("vault.passphrase.working", {
              percent: new Intl.NumberFormat(locale, { style: "percent" }).format(progress),
            })}
          </AppText>
        </View>
      ) : null}
      <PrimaryButton
        label={mode === "set" ? t("vault.passphrase.save") : t("vault.restore.unlock")}
        onPress={() => onSubmit(passphrase)}
        disabled={!ready}
        busy={busy}
      />
      {!busy ? (
        <Pressable accessibilityRole="button" onPress={onCancel} className="h-10 items-center justify-center active:opacity-60">
          <AppText weight="semibold" className="text-[15px] text-muted dark:text-muted-dark">
            {t("common.cancel")}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

function ActionRow({
  label,
  onPress,
  destructive,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="border-t border-line px-4 py-3.5 active:bg-select dark:border-line-dark dark:active:bg-select-dark"
    >
      <AppText
        weight="semibold"
        className={`text-[16px] ${destructive ? "text-danger dark:text-danger-dark" : "text-electric dark:text-electric-dark"}`}
        style={{ textAlign: "left" }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

export default function ProtectionScreen() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { isSignedIn, userId } = useAuth();
  const getToken = useGetToken();
  const { state, refresh } = useBackupState(getToken, !!isSignedIn);
  const [form, setForm] = useState<Form>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [missing, setMissing] = useState<RestorableIncident[] | null>(null);
  const [restoring, setRestoring] = useState<RestoreProgress | null>(null);

  // Incidents stored with the account that this device can now open.
  useEffect(() => {
    if (!isSignedIn || state.kind === "loading" || state.kind === "unavailable") return;
    let alive = true;
    listMissingIncidents(() => getToken())
      .then((list) => alive && setMissing(list))
      .catch(() => alive && setMissing([]));
    return () => {
      alive = false;
    };
  }, [getToken, isSignedIn, state.kind]);

  const submit = async (passphrase: string) => {
    if (!userId || !form) return;
    setBusy(true);
    setProgress(0);
    try {
      if (form === "set") {
        await saveBackup({ getToken: () => getToken(), userId, passphrase, onProgress: setProgress });
        showToast(t("vault.toast.passphraseSaved"));
      } else {
        await restoreBackup({ getToken: () => getToken(), userId, passphrase, onProgress: setProgress });
        showToast(t("vault.toast.keysRestored"));
      }
      setForm(null);
      refresh();
    } catch (error) {
      if (error instanceof VaultError && error.reason === "authentication_failed") {
        showToast(t("vault.restore.wrongPassphrase"), "error");
      } else {
        Sentry.captureException(error, { tags: { feature: "vault-backup" } });
        showToast(t("vault.passphrase.failed"), "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = () =>
    Alert.alert(t("vault.passphrase.removeTitle"), t("vault.passphrase.removeBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("vault.passphrase.remove"),
        style: "destructive",
        onPress: async () => {
          try {
            await removeBackup(() => getToken());
            showToast(t("vault.toast.passphraseRemoved"));
            refresh();
          } catch (error) {
            Sentry.captureException(error, { tags: { feature: "vault-backup" } });
            showToast(t("vault.passphrase.failed"), "error");
          }
        },
      },
    ]);

  const restore = async () => {
    if (!missing?.length) return;
    setRestoring({ done: 0, total: missing.reduce((n, i) => n + i.evidence.length, 0) });
    try {
      const count = await restoreIncidents(() => getToken(), missing, setRestoring);
      if (count > 0) showToast(t("vault.toast.incidentsRestored", { count }));
      if (count < missing.length) showToast(t("vault.restore.partial"), "error");
      setMissing(await listMissingIncidents(() => getToken()).catch(() => []));
    } catch (error) {
      Sentry.captureException(error, { tags: { feature: "vault-restore" } });
      showToast(t("vault.restore.failed"), "error");
    } finally {
      setRestoring(null);
    }
  };

  let recovery;
  if (!isSignedIn) {
    recovery = (
      <View className="px-4 py-3.5">
        <AppText className="text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {t("vault.passphrase.signedOut")}
        </AppText>
        <View className="mt-3">
          <PrimaryButton label={t("account.signIn")} onPress={() => router.push("/sign-in")} />
        </View>
      </View>
    );
  } else if (state.kind === "loading") {
    recovery = (
      <SkeletonScreen>
        <View className="gap-2 px-4 py-4">
          <Skeleton height={16} width="70%" />
          <Skeleton height={14} width="90%" />
        </View>
      </SkeletonScreen>
    );
  } else if (state.kind === "unavailable") {
    recovery = (
      <View className="gap-3 px-4 py-3.5">
        <AppText className="text-[14px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {t("vault.passphrase.unavailable")}
        </AppText>
        <PrimaryButton label={t("guidance.status.retry")} onPress={refresh} />
      </View>
    );
  } else {
    const status =
      state.kind === "none"
        ? t("vault.passphrase.none")
        : state.kind === "current"
          ? t("vault.passphrase.current")
          : state.kind === "outdated"
            ? t("vault.passphrase.outdated")
            : t("vault.passphrase.restorable");
    const good = state.kind === "current";
    recovery = (
      <>
        <View className="flex-row items-start gap-3 px-4 py-3.5">
          <SymbolView
            name={good ? { ios: "checkmark.seal.fill", android: "verified" } : { ios: "key.fill", android: "key" }}
            size={20}
            tintColor={good ? palette.success : palette.electric}
          />
          <AppText className="flex-1 text-[14px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {status}
          </AppText>
        </View>
        {form ? (
          <PassphraseForm
            mode={form}
            busy={busy}
            progress={progress}
            onSubmit={(p) => void submit(p)}
            onCancel={() => setForm(null)}
          />
        ) : state.kind === "restorable" ? (
          <ActionRow label={t("vault.restore.useBackup")} onPress={() => setForm("restore")} />
        ) : (
          <>
            <ActionRow
              label={
                state.kind === "none"
                  ? t("vault.passphrase.set")
                  : state.kind === "outdated"
                    ? t("vault.passphrase.update")
                    : t("vault.passphrase.change")
              }
              onPress={() => setForm("set")}
            />
            {state.kind !== "none" ? (
              <ActionRow label={t("vault.passphrase.remove")} destructive onPress={confirmRemove} />
            ) : null}
          </>
        )}
      </>
    );
  }

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("vault.title")} onBack={goBack} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 + insets.bottom }}
      >
        <View className="mt-1 items-center gap-2 rounded-[20px] border border-line bg-sheet px-5 py-5 dark:border-line-dark dark:bg-sheet-dark">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-success-soft dark:bg-success-soft-dark">
            <SymbolView name={{ ios: "lock.shield.fill", android: "shield_lock" }} size={28} tintColor={palette.success} />
          </View>
          <AppText weight="bold" accessibilityRole="header" className="text-center text-[18px] text-ink dark:text-ink-dark">
            {t("vault.headline")}
          </AppText>
          <AppText className="text-center text-[14px] leading-[20px] text-muted dark:text-muted-dark">
            {t("vault.summary")}
          </AppText>
        </View>

        <SettingsSection title={t("vault.howTitle")}>
          <View className="px-4 py-1">
            <Fact icon={{ ios: "iphone.gen3", android: "smartphone" }} text={t("vault.facts.device")} />
            <Fact icon={{ ios: "icloud.slash", android: "cloud_off" }} text={t("vault.facts.storage")} />
            <Fact icon={{ ios: "sparkles", android: "auto_awesome" }} text={t("vault.facts.analysis")} />
            <Fact icon={{ ios: "square.and.arrow.down", android: "download" }} text={t("vault.facts.copy")} />
          </View>
        </SettingsSection>

        <SettingsSection title={t("vault.passphrase.title")} footer={t("vault.passphrase.footer")}>
          {recovery}
        </SettingsSection>

        {missing && missing.length > 0 ? (
          <SettingsSection title={t("vault.restore.title")}>
            <View className="gap-3 px-4 py-3.5">
              <AppText className="text-[14px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {t("vault.restore.available", { count: missing.length })}
              </AppText>
              {restoring ? (
                <Pulse active>
                  <AppText className="text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                    {t("vault.restore.progress", { done: restoring.done, total: restoring.total })}
                  </AppText>
                </Pulse>
              ) : null}
              <PrimaryButton
                label={t("vault.restore.button", { count: missing.length })}
                onPress={() => void restore()}
                busy={!!restoring}
              />
            </View>
          </SettingsSection>
        ) : null}
      </ScrollView>
    </View>
  );
}
