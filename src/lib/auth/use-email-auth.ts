import { useSignIn, useSignUp } from "@clerk/expo";
import { useState } from "react";

import { clerkErrorCode } from "@/lib/auth/errors";

// Email + password: one flow for existing and new accounts. The address
// decides the path:
// - new address → a 6-digit code proves it, then the person picks a password
//   (typed twice) and the account is created;
// - known address with a password → password; "Forgot password?" sends a
//   code, then a new password;
// - known address without one (made before passwords, or with Apple/Google)
//   → the same code + new password steps, so every email account ends up
//   with a password.
// Clerk Core 3 method-based API: every call resolves to { error }, and
// finalize() activates the session.

/** What the 6-digit code is for. */
export type CodePurpose = "signUp" | "signIn" | "reset" | "trust";

export type EmailAuthResult =
  | { ok: true; next: "password" | "code" | "newPassword" }
  | { ok: true; next: "done"; newAccount: boolean }
  | { ok: false; error: unknown; incomplete?: boolean };

const failed = (error: unknown): EmailAuthResult => ({ ok: false, error });
const incomplete: EmailAuthResult = {
  ok: false,
  error: null,
  incomplete: true,
};

export function useEmailAuth() {
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const [purpose, setPurpose] = useState<CodePurpose | null>(null);

  const withCode = (next: CodePurpose): EmailAuthResult => {
    setPurpose(next);
    return { ok: true, next: "code" };
  };

  // Ends every sign-in path: activate the session, or ask for the new-device
  // code Clerk wants first. Anything else (e.g. a second factor turned on
  // for this account) isn't part of this flow: report it instead of
  // half-signing in.
  const finishSignIn = async (): Promise<EmailAuthResult> => {
    if (signIn.status === "needs_client_trust") {
      const { error } = await signIn.mfa.sendEmailCode();
      return error ? failed(error) : withCode("trust");
    }
    if (signIn.status !== "complete") return incomplete;
    const { error } = await signIn.finalize();
    return error
      ? failed(error)
      : { ok: true, next: "done", newAccount: false };
  };

  const forgotPassword = async (): Promise<EmailAuthResult> => {
    const { error } = await signIn.resetPasswordEmailCode.sendCode();
    return error ? failed(error) : withCode("reset");
  };

  const start = async (emailAddress: string): Promise<EmailAuthResult> => {
    const { error } = await signIn.create({ identifier: emailAddress });
    if (error) {
      if (clerkErrorCode(error) !== "form_identifier_not_found") {
        return failed(error);
      }
      const created = await signUp.create({ emailAddress });
      if (created.error) return failed(created.error);
      const sent = await signUp.verifications.sendEmailCode();
      return sent.error ? failed(sent.error) : withCode("signUp");
    }

    const strategies = signIn.supportedFirstFactors.map((f) => f.strategy);
    if (strategies.includes("password")) {
      setPurpose(null);
      return { ok: true, next: "password" };
    }
    if (strategies.includes("reset_password_email_code")) {
      return forgotPassword();
    }
    // No way to set a password from here: a plain code still signs in.
    const sent = await signIn.emailCode.sendCode();
    return sent.error ? failed(sent.error) : withCode("signIn");
  };

  const signInWithPassword = async (
    password: string,
  ): Promise<EmailAuthResult> => {
    const { error } = await signIn.password({ password });
    return error ? failed(error) : finishSignIn();
  };

  const verifyCode = async (code: string): Promise<EmailAuthResult> => {
    switch (purpose) {
      case "signUp": {
        const { error } = await signUp.verifications.verifyEmailCode({ code });
        if (error) return failed(error);
        if (signUp.status === "complete") {
          const finalized = await signUp.finalize();
          return finalized.error
            ? failed(finalized.error)
            : { ok: true, next: "done", newAccount: true };
        }
        // Only the password left: that's the next step. Anything else the
        // instance might ask for (e.g. a name) isn't part of this flow.
        const missing = signUp.missingFields.filter((f) => f !== "password");
        return missing.length === 0
          ? { ok: true, next: "newPassword" }
          : incomplete;
      }
      case "reset": {
        const { error } = await signIn.resetPasswordEmailCode.verifyCode({
          code,
        });
        if (error) return failed(error);
        return signIn.status === "needs_new_password"
          ? { ok: true, next: "newPassword" }
          : finishSignIn();
      }
      case "trust": {
        const { error } = await signIn.mfa.verifyEmailCode({ code });
        return error ? failed(error) : finishSignIn();
      }
      default: {
        const { error } = await signIn.emailCode.verifyCode({ code });
        return error ? failed(error) : finishSignIn();
      }
    }
  };

  /** The password chosen after the code: a new account's, or a reset. */
  const setNewPassword = async (password: string): Promise<EmailAuthResult> => {
    if (purpose === "signUp") {
      // On a sign-up that already exists this adds the password to it (the
      // verified address is kept).
      const { error } = await signUp.password({ password });
      if (error) return failed(error);
      if (signUp.status !== "complete") return incomplete;
      const finalized = await signUp.finalize();
      return finalized.error
        ? failed(finalized.error)
        : { ok: true, next: "done", newAccount: true };
    }
    const { error } = await signIn.resetPasswordEmailCode.submitPassword({
      password,
      // A forgotten password may be a stolen one: other devices sign out.
      signOutOfOtherSessions: true,
    });
    return error ? failed(error) : finishSignIn();
  };

  const resendCode = async (): Promise<{ ok: boolean; error?: unknown }> => {
    const { error } =
      purpose === "signUp"
        ? await signUp.verifications.sendEmailCode()
        : purpose === "reset"
          ? await signIn.resetPasswordEmailCode.sendCode()
          : purpose === "trust"
            ? await signIn.mfa.sendEmailCode()
            : await signIn.emailCode.sendCode();
    return error ? { ok: false, error } : { ok: true };
  };

  const reset = () => {
    setPurpose(null);
    void signIn.reset();
    void signUp.reset();
  };

  return {
    purpose,
    start,
    signInWithPassword,
    forgotPassword,
    verifyCode,
    setNewPassword,
    resendCode,
    reset,
  };
}
