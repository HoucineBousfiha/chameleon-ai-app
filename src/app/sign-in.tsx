// Sign in (design/auth-screen-ui.png). Opened when an action needs an account
// (Analyze, Settings → Sign in); recording never does. One combined flow for
// new and existing accounts: Apple and Google through Clerk's browser sign-in,
// email with a 6-digit code. Closes itself once signed in. `reason=report`
// (View report while signed out) adds a notice saying why an account is
// needed; the report opens by itself after sign-in.
import { useAuth, useSSO } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppleMark, GoogleMark } from "@/components/auth/brand-icons";
import { LegalNotice } from "@/components/auth/legal-notice";
import { ProviderButton } from "@/components/auth/provider-button";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { OrganicBackground } from "@/components/splash/organic-background";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useLanguage } from "@/i18n";
import { signInMethods, type SignInMethod } from "@/lib/auth/config";
import { authErrorKey, type AuthErrorKey } from "@/lib/auth/errors";
import { useEmailCode } from "@/lib/auth/use-email-code";
import { track } from "@/lib/events/track";
import { Sentry } from "@/lib/sentry";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";
import { showToast } from "@/lib/toast";

type Step = "options" | "email" | "code";
const RESEND_SECONDS = 30;
// Provider marks share one optical size (design: all icons the same size).
const ICON_SIZE = 20;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignInScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
  const { isSignedIn } = useAuth();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const { startSSOFlow } = useSSO();
  const emailFlow = useEmailCode();

  const [step, setStep] = useState<Step>("options");
  const [busy, setBusy] = useState<SignInMethod | "send" | "verify" | null>(
    null,
  );
  const [errorKey, setErrorKey] = useState<
    AuthErrorKey | "auth.errors.incomplete" | null
  >(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);

  // Signed in (here or elsewhere): this screen's job is done.
  useEffect(() => {
    if (isSignedIn && router.canGoBack()) router.back();
  }, [isSignedIn]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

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
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const sendCode = async () => {
    const address = email.trim().toLowerCase();
    if (!EMAIL.test(address)) {
      setErrorKey("auth.errors.emailInvalid");
      return;
    }
    setErrorKey(null);
    setBusy("send");
    try {
      const result = await emailFlow.sendCode(address);
      if (!result.ok) return fail(result.error);
      setEmail(address);
      setCode("");
      setResendIn(RESEND_SECONDS);
      setStep("code");
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const verify = async (value: string) => {
    if (value.length !== 6 || busy) return;
    setErrorKey(null);
    setBusy("verify");
    try {
      const result = await emailFlow.verifyCode(value);
      if (result.ok) succeeded("email", result.newAccount);
      else fail(result.error, result.incomplete);
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    setErrorKey(null);
    const result = await emailFlow.resendCode();
    if (result.ok) setResendIn(RESEND_SECONDS);
    else fail(result.error);
  };

  const back = () => {
    setErrorKey(null);
    if (step === "code") {
      setStep("email");
      setCode("");
    } else if (step === "email") {
      emailFlow.reset();
      setStep("options");
    } else {
      router.back();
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
            <Heading title={t("auth.title")} body={t("auth.body")} />
            <View className="mt-7 gap-3">
              {signInMethods().map(optionButton)}
            </View>
            <ErrorText errorKey={errorKey} />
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
            <Heading title={t("auth.emailTitle")} body={t("auth.emailBody")} />
            <Field
              accessibilityLabel={t("auth.emailLabel")}
              value={email}
              onChangeText={setEmail}
              placeholder={t("auth.emailPlaceholder")}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={() => void sendCode()}
              autoFocus
            />
            <ErrorText errorKey={errorKey} />
            <View className="mt-5">
              <PrimaryButton
                label={t("auth.sendCode")}
                disabled={busy !== null || email.trim().length === 0}
                onPress={() => void sendCode()}
              />
            </View>
          </>
        ) : (
          <>
            <Heading
              title={t("auth.codeTitle")}
              body={t("auth.codeBody", { email })}
            />
            <Field
              accessibilityLabel={t("auth.codeLabel")}
              value={code}
              onChangeText={(value) => {
                const digits = value.replace(/\D/g, "").slice(0, 6);
                setCode(digits);
                if (digits.length === 6) void verify(digits);
              }}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              autoFocus
              code
            />
            <ErrorText errorKey={errorKey} />
            <View className="mt-5">
              <PrimaryButton
                label={t("auth.verify")}
                disabled={busy !== null || code.length !== 6}
                onPress={() => void verify(code)}
              />
            </View>
            <View className="mt-4 flex-row justify-between">
              <Pressable
                accessibilityRole="button"
                disabled={resendIn > 0 || busy !== null}
                onPress={() => void resend()}
                hitSlop={8}
              >
                <AppText
                  weight="semibold"
                  className={`text-[14px] ${
                    resendIn > 0
                      ? "text-muted dark:text-muted-dark"
                      : "text-electric dark:text-electric-dark"
                  }`}
                >
                  {resendIn > 0
                    ? t("auth.resendIn", { seconds: resendIn })
                    : t("auth.resend")}
                </AppText>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={back} hitSlop={8}>
                <AppText
                  weight="semibold"
                  className="text-[14px] text-electric dark:text-electric-dark"
                >
                  {t("auth.changeEmail")}
                </AppText>
              </Pressable>
            </View>
          </>
        )}

        {/* Clerk's bot protection mounts here for sign-ups. */}
        <View nativeID="clerk-captcha" />
      </ScrollView>
    </View>
  );
}

function Heading({ title, body }: { title: string; body: string }) {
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

function ErrorText({ errorKey }: { errorKey: string | null }) {
  const { t } = useTranslation();
  if (!errorKey) return null;
  return (
    <AppText
      accessibilityLiveRegion="assertive"
      className="mt-3 text-center text-[14px] leading-[20px] text-danger dark:text-danger-dark"
    >
      {t(errorKey as AuthErrorKey)}
    </AppText>
  );
}

function Field({ code, ...props }: TextInputProps & { code?: boolean }) {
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
