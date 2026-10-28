import { Platform } from "react-native";

// Clerk configuration for the app. The publishable key is public by design
// (EXPO_PUBLIC_): it identifies the Clerk instance, it grants nothing.

export function clerkPublishableKey(): string {
  const key = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();
  if (!key) {
    throw new Error(
      "EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is empty. Add it to .env (Clerk Dashboard → API keys), then restart `npx expo start`.",
    );
  }
  return key;
}

export type SignInMethod = "apple" | "google" | "email";

/**
 * The platform's own provider first (Apple on iOS, Google on Android), the
 * other one second, email always last.
 */
export function signInMethods(): SignInMethod[] {
  return Platform.OS === "android"
    ? ["google", "apple", "email"]
    : ["apple", "google", "email"];
}
