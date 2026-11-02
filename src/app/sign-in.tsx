// Sign in (design/auth-screen-ui.png). Opened when an action needs an account
// (Analyze, Settings → Sign in); recording never does. One combined flow for
// new and existing accounts: Apple through the native sheet on iOS, Google (and
// Apple on Android) through Clerk's browser sign-in, or email + password (a new
// address is verified with a 6-digit code before its password is chosen; a
// forgotten password is reset the same way; see use-email-auth.ts). Closes
// itself once signed in. `reason=report`
// (View report while signed out) adds a notice saying why an account is
// needed; the report opens by itself after sign-in.
import { useAuth, useClerk, useSSO } from "@clerk/expo";
import { useSignInWithApple } from "@clerk/expo/apple";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AuthError,
  AuthField,
  AuthHeading,
  CodeField,
  NewPasswordFields,
  PasswordField,
  ResendButton,
  TextLink,
  useResendTimer,
} from "@/components/auth/auth-form";
import { AppleMark, GoogleMark } from "@/components/auth/brand-icons";
import { LegalNotice } from "@/components/auth/legal-notice";
import { ProviderButton } from "@/components/auth/provider-button";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { OrganicBackground } from "@/components/splash/organic-background";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import {
  appleAttemptKey,
  appleSheetClosed,
  appleStopReason,
} from "@/lib/auth/apple";
import { signInMethods, type SignInMethod } from "@/lib/auth/config";
import {
  authErrorKey,
  clerkErrorCode,
  type AuthErrorKey,
} from "@/lib/auth/errors";
import { newPasswordProblem } from "@/lib/auth/password";
import { useEmailAuth, type EmailAuthResult } from "@/lib/auth/use-email-auth";
import { track } from "@/lib/events/track";
import { Sentry } from "@/lib/sentry";
import { usePalette } from "@/theme/use-palette";
import { showToast } from "@/lib/toast";

type Step = "options" | "email" | "password" | "code" | "newPassword";
type Busy =
  SignInMethod | "continue" | "password" | "forgot" | "verify" | "newPassword";
// Provider marks share one optical size (design: all icons the same size).
const ICON_SIZE = 20;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignInScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
  const { isSignedIn } = useAuth();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const clerk = useClerk();
  const { startSSOFlow } = useSSO();
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const emailFlow = useEmailAuth();

  const [step, setStep] = useState<Step>("options");
  const [busy, setBusy] = useState<Busy | null>(null);
  const [errorKey, setErrorKey] = useState<
    AuthErrorKey | "auth.errors.incomplete" | null
  >(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // The address a code was last sent to, while that attempt is still open:
  // continuing with it again goes back to the code instead of sending another
  // (Clerk limits how many codes one address can get).
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const resendTimer = useResendTimer();

  // Signed in (here or elsewhere): this screen's job is done.
  useEffect(() => {
    if (isSignedIn && router.canGoBack()) router.back();
  }, [isSignedIn]);

  const succeeded = (method: SignInMethod, newAccount: boolean) => {
    track("app/auth.signed-in", { method, newAccount });
    showToast(t("toast.signedIn"));
  };

  const fail = (error: unknown, incomplete = false) => {
    if (error) Sentry.captureException(error, { tags: { feature: "auth" } });
    setErrorKey(incomplete ? "auth.errors.incomplete" : authErrorKey(error));
  };

  const social = async (method: "apple" | "google") => {
    setErrorKey(null);
    setBusy(method);
    try {
      if (method === "apple" && Platform.OS === "ios") {
        const before = appleAttemptKey(clerk.client);
        const result = await startAppleAuthenticationFlow();
        if (result.createdSessionId && result.setActive) {
          await result.setActive({ session: result.createdSessionId });
          succeeded(method, !!result.signUp?.createdSessionId);
          return;
        }
        // Closed the sheet: not an error, just stay here.
        if (appleSheetClosed(before, result)) return;
        fail(new Error(appleStopReason(result)), true);
        return;
      }
      const result = await startSSOFlow({
        strategy: method === "apple" ? "oauth_apple" : "oauth_google",
      });
      if (result.createdSessionId && result.setActive) {
        await result.setActive({ session: result.createdSessionId });
        succeeded(method, !!result.signUp?.createdSessionId);
        return;
      }
      // Closed the browser: not an error, just stay here.
      const type = result.authSessionResult?.type;
      if (type === "cancel" || type === "dismiss") return;
      fail(null, true);
    } catch (error) {
      // Clerk's docs say a closed Apple sheet rejects with this; the installed
      // hook resolves instead (see apple.ts). Both stay silent.
      if (clerkErrorCode(error) === "ERR_REQUEST_CANCELED") return;
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  // Every email step goes through here: run it, then show what's next.
  const run = async (kind: Busy, action: () => Promise<EmailAuthResult>) => {
    setErrorKey(null);
    setBusy(kind);
    try {
      const result = await action();
      if (!result.ok) return fail(result.error, result.incomplete);
      if (result.next === "done") return succeeded("email", result.newAccount);
      if (result.next === "code") {
        setCode("");
        setCodeSentTo(email.trim().toLowerCase());
        resendTimer.restart();
      }
      if (result.next === "newPassword") {
        setPassword("");
        setConfirm("");
      }
      setStep(result.next);
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const continueWithEmail = () => {
    const address = email.trim().toLowerCase();
    if (!EMAIL.test(address)) {
      setErrorKey("auth.errors.emailInvalid");
      return;
    }
    setEmail(address);
    setPassword("");
    if (codeSentTo === address) {
      setErrorKey(null);
      setStep("code");
      return;
    }
    if (codeSentTo) {
      emailFlow.reset();
      setCodeSentTo(null);
    }
    void run("continue", () => emailFlow.start(address));
  };

  const verify = (value: string) => {
    if (value.length !== 6 || busy) return;
    void run("verify", () => emailFlow.verifyCode(value));
  };

  const submitPassword = () => {
    if (!password || busy) return;
    void run("password", () => emailFlow.signInWithPassword(password));
  };

  const submitNewPassword = () => {
    if (busy) return;
    const problem = newPasswordProblem(password, confirm);
    if (problem) {
      setErrorKey(problem);
      return;
    }
    void run("newPassword", () => emailFlow.setNewPassword(password));
  };

  const resend = async () => {
    setErrorKey(null);
    const result = await emailFlow.resendCode();
    if (result.ok) resendTimer.restart();
    else fail(result.error);
  };

  const back = () => {
    setErrorKey(null);
    if (step === "options") {
      router.back();
    } else if (step === "email") {
      setStep("options");
    } else if (step === "code") {
      // Keep the attempt: the same address comes back to this code.
      setStep("email");
    } else {
      // Any other step starts over from the address.
      emailFlow.reset();
      setCodeSentTo(null);
      setCode("");
      setPassword("");
      setConfirm("");
      setStep("email");
    }
  };

  const optionButton = (method: SignInMethod) => {
    if (method === "apple") {
      return (
        <ProviderButton
          key={method}
          solid
          label={t("auth.apple")}
          icon={
            Platform.OS === "ios" ? (
              <SymbolView
                name="apple.logo"
                size={ICON_SIZE}
                tintColor={palette.canvas}
              />
            ) : (
              <AppleMark size={ICON_SIZE + 2} color={palette.canvas} />
            )
          }
          busy={busy === "apple"}
          disabled={busy !== null}
          onPress={() => void social("apple")}
        />
      );
    }
    if (method === "google") {
      return (
        <ProviderButton
          key={method}
          label={t("auth.google")}
          icon={<GoogleMark size={ICON_SIZE - 1} />}
          busy={busy === "google"}
          disabled={busy !== null}
          onPress={() => void social("google")}
        />
      );
    }
    return (
      <ProviderButton
        key={method}
        label={t("auth.email")}
        icon={
          <SymbolView
            name={{ ios: "envelope", android: "mail" }}
            size={ICON_SIZE}
            tintColor={palette.ink}
          />
        }
        disabled={busy !== null}
        onPress={() => {
          setErrorKey(null);
          setStep("email");
        }}
      />
    );
  };

  return (
    <View className="flex-1">
      {/* The same soft shapes as Home, so sign-in feels part of the app. */}
      <OrganicBackground flow="home" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 28,
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 24,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            step === "options" ? t("auth.close") : t("common.back")
          }
          hitSlop={8}
          onPress={back}
          className="-ms-2 h-11 w-11 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
        >
          <SymbolView
            name={
              step === "options"
                ? { ios: "xmark", android: "close" }
                : { ios: "chevron.backward", android: "arrow_back" }
            }
            size={20}
            tintColor={palette.ink}
          />
        </Pressable>

        <View className="mt-2 items-center">
          <BrandLockup variant="stacked" />
        </View>

        {step === "options" ? (
          <>
            {reason === "report" ? (
              <View
                accessibilityRole="alert"
                className="mt-6 flex-row items-start gap-3 rounded-[16px] border border-line bg-select p-3.5 dark:border-line-dark dark:bg-select-dark"
              >
                <SymbolView
                  name={{ ios: "lock.doc", android: "lock" }}
                  size={20}
                  tintColor={palette.electric}
                />
                <View className="flex-1">
                  <AppText
                    weight="semibold"
                    className="text-[15px] text-ink dark:text-ink-dark"
                    style={{ textAlign: "left" }}
                  >
                    {t("auth.reportNotice.title")}
                  </AppText>
                  <AppText
                    className="mt-0.5 text-[14px] leading-[20px] text-muted dark:text-muted-dark"
                    style={{ textAlign: "left" }}
                  >
                    {t("auth.reportNotice.body")}
                  </AppText>
                </View>
              </View>
            ) : null}
            <AuthHeading title={t("auth.title")} body={t("auth.body")} />
            <View className="mt-7 gap-3">
              {signInMethods().map(optionButton)}
            </View>
            <AuthError errorKey={errorKey} />
            {/* Belongs with the options: right under them. */}
            <AppText className="mt-5 text-center text-[13px] leading-[19px] text-muted dark:text-muted-dark">
              {t("auth.footer")}
            </AppText>
            {/* Legal at the bottom of the screen, apart from everything else. */}
            <View className="min-h-10 flex-1" />
            <View className="px-2">
              <LegalNotice />
            </View>
          </>
        ) : step === "email" ? (
          <>
            <AuthHeading
              title={t("auth.emailTitle")}
              body={t("auth.emailBody")}
            />
            <AuthField
              accessibilityLabel={t("auth.emailLabel")}
              value={email}
              onChangeText={setEmail}
              placeholder={t("auth.emailPlaceholder")}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              onSubmitEditing={continueWithEmail}
              autoFocus
            />
            <AuthError errorKey={errorKey} />
            <View className="mt-5">
              <PrimaryButton
                label={t("auth.continue")}
                busy={busy === "continue"}
                disabled={busy !== null || email.trim().length === 0}
                onPress={continueWithEmail}
              />
            </View>
          </>
        ) : step === "password" ? (
          <>
            <AuthHeading
              title={t("auth.passwordTitle")}
              body={t("auth.passwordBody", { email })}
            />
            <PasswordField
              kind="current"
              label={t("auth.passwordLabel")}
              value={password}
              onChangeText={setPassword}
              returnKeyType="go"
              onSubmitEditing={submitPassword}
              autoFocus
            />
            <AuthError errorKey={errorKey} />
            <View className="mt-5">
              <PrimaryButton
                label={t("auth.signIn")}
                busy={busy === "password"}
                disabled={busy !== null || password.length === 0}
                onPress={submitPassword}
              />
            </View>
            <View className="mt-4 flex-row justify-between">
              <TextLink
                label={t("auth.forgotPassword")}
                busy={busy === "forgot"}
                disabled={busy !== null}
                onPress={() => void run("forgot", emailFlow.forgotPassword)}
              />
              <TextLink label={t("auth.changeEmail")} onPress={back} />
            </View>
          </>
        ) : step === "code" ? (
          <>
            <AuthHeading
              title={t("auth.codeTitle")}
              body={t("auth.codeBody", { email })}
            />
            <CodeField value={code} onChange={setCode} onComplete={verify} />
            <AuthError errorKey={errorKey} />
            <View className="mt-5">
              <PrimaryButton
                label={t("auth.verify")}
                busy={busy === "verify"}
                disabled={busy !== null || code.length !== 6}
                onPress={() => verify(code)}
              />
            </View>
            <View className="mt-4 flex-row justify-between">
              <ResendButton
                secondsLeft={resendTimer.secondsLeft}
                disabled={busy !== null}
                onPress={() => void resend()}
              />
              <TextLink label={t("auth.changeEmail")} onPress={back} />
            </View>
          </>
        ) : (
          <>
            {emailFlow.purpose === "signUp" ? (
              <AuthHeading
                title={t("auth.createPasswordTitle")}
                body={t("auth.createPasswordBody")}
              />
            ) : (
              <AuthHeading
                title={t("auth.resetPasswordTitle")}
                body={t("auth.resetPasswordBody", { email })}
              />
            )}
            <NewPasswordFields
              password={password}
              confirm={confirm}
              onChangePassword={setPassword}
              onChangeConfirm={setConfirm}
              onSubmit={submitNewPassword}
            />
            <AuthError errorKey={errorKey} />
            <View className="mt-5">
              <PrimaryButton
                label={
                  emailFlow.purpose === "signUp"
                    ? t("auth.createAccount")
                    : t("auth.savePassword")
                }
                busy={busy === "newPassword"}
                disabled={
                  busy !== null || password.length === 0 || confirm.length === 0
                }
                onPress={submitNewPassword}
              />
            </View>
          </>
        )}

        {/* Clerk's bot protection mounts here for sign-ups. */}
        <View nativeID="clerk-captcha" />
      </ScrollView>
    </View>
  );
}
