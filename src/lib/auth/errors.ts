import { isClerkAPIResponseError } from "@clerk/expo";

// Clerk errors come with stable codes; we show our own translated message
// for the ones a person can act on, and a generic one for the rest.

export type AuthErrorKey =
  | "auth.errors.emailInvalid"
  | "auth.errors.codeIncorrect"
  | "auth.errors.codeExpired"
  | "auth.errors.tooManyAttempts"
  | "auth.errors.network"
  | "auth.errors.generic";

export function clerkErrorCode(error: unknown): string | null {
  if (isClerkAPIResponseError(error)) return error.errors[0]?.code ?? null;
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

export function authErrorKey(error: unknown): AuthErrorKey {
  switch (clerkErrorCode(error)) {
    case "form_param_format_invalid":
    case "form_identifier_invalid":
    case "form_param_nil":
      return "auth.errors.emailInvalid";
    case "form_code_incorrect":
    case "verification_failed":
      return "auth.errors.codeIncorrect";
    case "verification_expired":
      return "auth.errors.codeExpired";
    case "too_many_requests":
    case "user_locked":
      return "auth.errors.tooManyAttempts";
    case "network_error":
      return "auth.errors.network";
    default:
      return "auth.errors.generic";
  }
}
