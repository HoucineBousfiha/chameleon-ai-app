import { useSignIn, useSignUp } from "@clerk/expo";
import { useState } from "react";

import { clerkErrorCode } from "@/lib/auth/errors";

// Passwordless email: one flow for existing and new accounts. Sending a code
// tries sign-in first; if Clerk doesn't know the address, it becomes a
// sign-up with the same address. The person only ever sees "send code →
// enter code". (Clerk Core 3 method-based API: every call resolves to
// { error }, and finalize() activates the session.)

type Mode = "signIn" | "signUp";

export type EmailCodeResult =
  | { ok: true; newAccount: boolean }
  | { ok: false; error: unknown; incomplete?: boolean };

export function useEmailCode() {
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const [mode, setMode] = useState<Mode | null>(null);

  const sendCode = async (
    emailAddress: string,
  ): Promise<{ ok: true } | { ok: false; error: unknown }> => {
    const { error } = await signIn.emailCode.sendCode({ emailAddress });
    if (!error) {
      setMode("signIn");
      return { ok: true };
    }
    if (clerkErrorCode(error) !== "form_identifier_not_found") {
      return { ok: false, error };
    }
    const created = await signUp.create({ emailAddress });
    if (created.error) return { ok: false, error: created.error };
    const sent = await signUp.verifications.sendEmailCode();
    if (sent.error) return { ok: false, error: sent.error };
    setMode("signUp");
    return { ok: true };
  };

  const resendCode = async (): Promise<{ ok: boolean; error?: unknown }> => {
    const { error } =
      mode === "signUp"
        ? await signUp.verifications.sendEmailCode()
        : await signIn.emailCode.sendCode();
    return error ? { ok: false, error } : { ok: true };
  };

  const verifyCode = async (code: string): Promise<EmailCodeResult> => {
    if (mode === "signUp") {
      const { error } = await signUp.verifications.verifyEmailCode({ code });
      if (error) return { ok: false, error };
      // Anything else required (e.g. a name, if the instance asks for one)
      // isn't part of this flow: report it instead of half-signing in.
      if (signUp.status !== "complete") {
        return { ok: false, error: null, incomplete: true };
      }
      const finalized = await signUp.finalize();
      return finalized.error
        ? { ok: false, error: finalized.error }
        : { ok: true, newAccount: true };
    }

    const { error } = await signIn.emailCode.verifyCode({ code });
    if (error) return { ok: false, error };
    // e.g. a second factor turned on for this account: not handled here.
    if (signIn.status !== "complete") {
      return { ok: false, error: null, incomplete: true };
    }
    const finalized = await signIn.finalize();
    return finalized.error
      ? { ok: false, error: finalized.error }
      : { ok: true, newAccount: false };
  };

  const reset = () => {
    setMode(null);
    void signIn.reset();
    void signUp.reset();
  };

  return { sendCode, resendCode, verifyCode, reset };
}
