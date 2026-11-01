// The pieces the email steps share: sign-in (email, code, password) and
// Profile → Change password (code, new password).
import { SymbolView } from "expo-symbols";
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type Ref,
} from "react";
import { useTranslation } from "react-i18next";
import { Pressable, TextInput, View, type TextInputProps } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Pulse } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

export const RESEND_SECONDS = 30;

export function AuthHeading({ title, body }: { title: string; body: string }) {
  return (
    <View className="mt-7 items-center">
      <AppText
        weight="extrabold"
        accessibilityRole="header"
        className="text-center text-[24px] leading-[30px] text-ink dark:text-ink-dark"
      >
        {title}
      </AppText>
      <AppText className="mt-2 text-center text-[15px] leading-[22px] text-muted dark:text-muted-dark">
        {body}
      </AppText>
    </View>
  );
}

export function AuthError({ errorKey }: { errorKey: string | null }) {
  const { t } = useTranslation();
  if (!errorKey) return null;
  return (
    <AppText
      accessibilityLiveRegion="assertive"
      className="mt-3 text-center text-[14px] leading-[20px] text-danger dark:text-danger-dark"
    >
      {t(errorKey as AuthErrorKey, { min: PASSWORD_MIN_LENGTH })}
    </AppText>
  );
}

export function AuthField({
  code,
  ...props
}: TextInputProps & { code?: boolean }) {
  const { palette } = usePalette();
  const { script } = useLanguage();
  return (
    <TextInput
      {...props}
      placeholderTextColor={palette.muted}
      className="mt-6 h-[54px] rounded-[14px] border border-line bg-sheet px-4 text-ink dark:border-line-dark dark:bg-sheet-dark dark:text-ink-dark"
      style={{
        fontFamily: fontFamily(
          code ? "latin" : script,
          code ? "bold" : "regular",
        ),
        fontSize: code ? 24 : 16,
        letterSpacing: code ? 8 : 0,
        textAlign: code ? "center" : "left",
        // Emails and codes are always left-to-right.
        writingDirection: "ltr",
      }}
    />
  );
}

/** The 6-digit code: digits only, submits itself once complete. */
export function CodeField({
  value,
  onChange,
  onComplete,
}: {
  value: string;
  onChange: (code: string) => void;
  onComplete: (code: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <AuthField
      accessibilityLabel={t("auth.codeLabel")}
      value={value}
      onChangeText={(text) => {
        const digits = text.replace(/\D/g, "").slice(0, 6);
        onChange(digits);
        if (digits.length === 6) onComplete(digits);
      }}
      keyboardType="number-pad"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={6}
      autoFocus
      code
    />
  );
}

/**
 * A password input with a show/hide button at the end. `kind="new"` lets
 * the system suggest a strong password and offer to save it.
 */
export function PasswordField({
  kind,
  label,
  className = "mt-6",
  ref,
  ...props
}: Omit<TextInputProps, "secureTextEntry"> & {
  kind: "current" | "new";
  label: string;
  className?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { script } = useLanguage();
  const [visible, setVisible] = useState(false);

  return (
    <View
      className={`h-[54px] flex-row items-center rounded-[14px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark ${className}`}
    >
      <TextInput
        {...props}
        ref={ref}
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={palette.muted}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete={kind === "new" ? "new-password" : "current-password"}
        textContentType={kind === "new" ? "newPassword" : "password"}
        passwordRules={
          kind === "new" ? `minlength: ${PASSWORD_MIN_LENGTH};` : undefined
        }
        className="h-full flex-1 ps-4 text-ink dark:text-ink-dark"
        style={{
          fontFamily: fontFamily(script, "regular"),
          fontSize: 16,
          textAlign: "left",
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          visible ? t("auth.hidePassword") : t("auth.showPassword")
        }
        hitSlop={6}
        onPress={() => setVisible((v) => !v)}
        className="h-full w-12 items-center justify-center"
      >
        <SymbolView
          name={
            visible
              ? { ios: "eye.slash", android: "visibility_off" }
              : { ios: "eye", android: "visibility" }
          }
          size={20}
          tintColor={palette.muted}
        />
      </Pressable>
    </View>
  );
}

/** New password + repeat, with the length rule under them. */
export function NewPasswordFields({
  password,
  confirm,
  onChangePassword,
  onChangeConfirm,
  onSubmit,
}: {
  password: string;
  confirm: string;
  onChangePassword: (value: string) => void;
  onChangeConfirm: (value: string) => void;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <>
      <PasswordField
        kind="new"
        label={t("auth.newPasswordLabel")}
        value={password}
        onChangeText={onChangePassword}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => confirmRef.current?.focus()}
        autoFocus
      />
      <PasswordField
        kind="new"
        ref={confirmRef}
        label={t("auth.confirmPasswordLabel")}
        className="mt-3"
        value={confirm}
        onChangeText={onChangeConfirm}
        returnKeyType="done"
        onSubmitEditing={onSubmit}
      />
      <AppText
        className="mt-2 px-1 text-[13px] leading-[19px] text-muted dark:text-muted-dark"
        style={{ textAlign: "left" }}
      >
        {t("auth.passwordHint", { min: PASSWORD_MIN_LENGTH })}
      </AppText>
    </>
  );
}

/** Counts down from RESEND_SECONDS each time `restart()` is called. */
export function useResendTimer() {
  const [secondsLeft, setSecondsLeft] = useState(0);
  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft]);
  return { secondsLeft, restart: () => setSecondsLeft(RESEND_SECONDS) };
}

export function ResendButton({
  secondsLeft,
  disabled,
  onPress,
}: {
  secondsLeft: number;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={secondsLeft > 0 || disabled}
      onPress={onPress}
      hitSlop={8}
    >
      <AppText
        weight="semibold"
        className={`text-[14px] ${
          secondsLeft > 0
            ? "text-muted dark:text-muted-dark"
            : "text-electric dark:text-electric-dark"
        }`}
      >
        {secondsLeft > 0
          ? t("auth.resendIn", { seconds: secondsLeft })
          : t("auth.resend")}
      </AppText>
    </Pressable>
  );
}

/** A plain text link (e.g. "Forgot password?"). */
export function TextLink({
  label,
  onPress,
  disabled,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** The link's action is running: disabled, and the label pulses. */
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      hitSlop={8}
    >
      <Pulse active={busy}>
        <AppText
          weight="semibold"
          className="text-[14px] text-electric dark:text-electric-dark"
        >
          {label}
        </AppText>
      </Pulse>
    </Pressable>
  );
}
