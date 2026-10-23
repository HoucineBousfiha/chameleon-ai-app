import * as Sentry from "@sentry/react-native";
import { isRunningInExpoGo } from "expo";

import {
  buildPaymentScope,
  isUserCancelledPurchase,
  type PaymentErrorContext,
} from "./payment-tags";

const apiUrl = process.env.EXPO_PUBLIC_API_URL;

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  environment: __DEV__ ? "development" : "production",
  // Incident evidence is sensitive: no IPs or request bodies by default.
  sendDefaultPii: false,

  tracesSampleRate: __DEV__ ? 1.0 : 0.2,
  // Only our own API gets trace headers; ImageKit, RevenueCat, and Clerk do not.
  tracePropagationTargets: apiUrl ? [/^\/api\//, apiUrl] : [/^\/api\//],
  enableNativeFramesTracking: !isRunningInExpoGo(),

  replaysSessionSampleRate: __DEV__ ? 1.0 : 0.1,
  replaysOnErrorSampleRate: 1.0,

  integrations: [
    Sentry.expoRouterIntegration({ enableTimeToInitialDisplay: true }),
    Sentry.mobileReplayIntegration({
      maskAllText: true,
      maskAllImages: true,
      maskAllVectors: true,
    }),
    Sentry.feedbackIntegration({
      colorScheme: "system",
      showBranding: false,
      // Screenshots could capture evidence; keep feedback text-only.
      enableScreenshot: false,
    }),
  ],
});

export { Sentry };

export function setSentryUser(userId: string | null) {
  Sentry.setUser(userId ? { id: userId } : null);
}

export function capturePaymentError(error: unknown, context: PaymentErrorContext) {
  if (isUserCancelledPurchase(error)) return undefined;
  return Sentry.captureException(error, buildPaymentScope(error, context));
}
