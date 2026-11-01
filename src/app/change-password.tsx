// Profile → Change password (or Set a password, for accounts made with Apple,
// Google or an email code). The email address is verified first: a 6-digit
// code re-verifies the session (Clerk reverification), then the new password
// is typed twice. Other devices are signed out once it's saved.
import { useSession, useUser } from "@clerk/expo";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";

import {
  AuthError,
  AuthHeading,
  CodeField,
  NewPasswordFields,
  ResendButton,
  useResendTimer,
} from "@/components/auth/auth-form";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { PrimaryButton } from "@/components/ui/primary-button";
import { authErrorKey, type AuthErrorKey } from "@/lib/auth/errors";
import { newPasswordProblem } from "@/lib/auth/password";
import { Sentry } from "@/lib/sentry";
import { showToast } from "@/lib/toast";

type Step = "intro" | "code" | "password";

export default function ChangePasswordScreen() {
  const { t } = useTranslation();
  const { session } = useSession();
  const { user } = useUser();
  const resendTimer = useResendTimer();

  const [step, setStep] = useState<Step>("intro");
  const [busy, setBusy] = useState<"send" | "verify" | "save" | null>(null);
  const [errorKey, setErrorKey] = useState<AuthErrorKey | null>(null);
  const [emailAddressId, setEmailAddressId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const hasPassword = user?.passwordEnabled ?? false;
  const title = hasPassword
    ? t("profile.password.change")
    : t("profile.password.set");

  const attempt = async (
    kind: "send" | "verify" | "save",
    action: () => Promise<void>,
  ) => {
    setErrorKey(null);
    setBusy(kind);
    try {
      await action();
    } catch (error) {
      Sentry.captureException(error, { tags: { feature: "change-password" } });
      setErrorKey(authErrorKey(error));
    } finally {
      setBusy(null);
    }
  };

  const prepare = async (id: string) => {
    if (!session) throw new Error("No active session");
    await session.prepareFirstFactorVerification({
      strategy: "email_code",
      emailAddressId: id,
    });
    resendTimer.restart();
  };

  const sendCode = () =>
    attempt("send", async () => {
      if (!session || !user) throw new Error("No active session");
      const verification = await session.startVerification({
        level: "first_factor",
      });
      // Already verified a moment ago (e.g. just signed in): nothing to prove.
      if (verification.status === "complete") {
        setStep("password");
        return;
      }
      const factors = (verification.supportedFirstFactors ?? []).flatMap((f) =>
        f.strategy === "email_code" ? [f] : [],
      );
      const factor =
        factors.find((f) => f.emailAddressId === user.primaryEmailAddressId) ??
        factors[0];
      if (!factor) throw new Error("No email code factor for reverification");
      await prepare(factor.emailAddressId);
      setEmailAddressId(factor.emailAddressId);
      setCode("");
      setStep("code");
    });

  const verify = (value: string) => {
    if (value.length !== 6 || busy || !session) return;
    void attempt("verify", async () => {
      const verification = await session.attemptFirstFactorVerification({
        strategy: "email_code",
        code: value,
      });
      if (verification.status !== "complete") {
        throw new Error(`Reverification needs ${verification.status}`);
      }
      setPassword("");
      setConfirm("");
      setStep("password");
    });
  };

  const resend = () => {
    if (!emailAddressId) return;
    void attempt("send", () => prepare(emailAddressId));
  };

  const save = () => {
    if (busy || !user) return;
    const problem = newPasswordProblem(password, confirm);
    if (problem) {
      setErrorKey(problem);
      return;
    }
    void attempt("save", async () => {
      await user.updatePassword({
        newPassword: password,
        signOutOfOtherSessions: true,
      });
      showToast(t("toast.passwordSaved"));
      router.back();
    });
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={title} onBack={() => router.back()} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 28, paddingBottom: 32 }}
      >
        {step === "intro" ? (
          <>
            <AuthHeading
              title={t("profile.password.verifyTitle")}
              body={t("profile.password.verifyBody", { email })}
            />
            <AuthError errorKey={errorKey} />
            <View className="mt-7">
              <PrimaryButton
                label={t("auth.sendCode")}
                busy={busy === "send"}
                disabled={busy !== null || !email}
                onPress={() => void sendCode()}
              />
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
            <View className="mt-4 flex-row">
              <ResendButton
                secondsLeft={resendTimer.secondsLeft}
                disabled={busy !== null}
                onPress={resend}
              />
            </View>
          </>
        ) : (
          <>
            <AuthHeading
              title={
                hasPassword
                  ? t("auth.resetPasswordTitle")
                  : t("auth.createPasswordTitle")
              }
              body={t("auth.resetPasswordBody", { email })}
            />
            <NewPasswordFields
              password={password}
              confirm={confirm}
              onChangePassword={setPassword}
              onChangeConfirm={setConfirm}
              onSubmit={save}
            />
            <AuthError errorKey={errorKey} />
            <View className="mt-5">
              <PrimaryButton
                label={t("auth.savePassword")}
                busy={busy === "save"}
                disabled={
                  busy !== null || password.length === 0 || confirm.length === 0
                }
                onPress={save}
              />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
