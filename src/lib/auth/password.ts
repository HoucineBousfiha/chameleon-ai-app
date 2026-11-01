import type { AuthErrorKey } from "@/lib/auth/errors";

// Matches Clerk Dashboard → User & authentication → Password → Minimum
// length. Checked here so the person hears about it before the request;
// Clerk still enforces its own setting (form_password_length_too_short).
export const PASSWORD_MIN_LENGTH = 8;

/** What's wrong with a new password and its repeat, if anything. */
export function newPasswordProblem(
  password: string,
  confirm: string,
): AuthErrorKey | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return "auth.errors.passwordTooShort";
  }
  if (password !== confirm) return "auth.errors.passwordMismatch";
  return null;
}
