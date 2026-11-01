// Must stay the first import so Sentry is initialized before anything else runs.
import { syncDisclaimerAcceptance } from "@/lib/account/disclaimer-sync";
import { useGetToken } from "@/lib/auth/use-get-token";
import { noteAppUse } from "@/lib/review/ask-for-review";
import { Sentry, setSentryUser } from "@/lib/sentry";

import "../global.css";

import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { LocaleProvider, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { BillingSetup } from "@/components/billing/billing-setup";
import {
  RootErrorBoundary,
  ScreenErrorBoundary,
} from "@/components/feedback/error-screen";
import { PushSetup } from "@/components/feedback/push-setup";
import { ToastHost } from "@/components/feedback/toast-host";
import { UpdateRequiredGate } from "@/components/feedback/update-required-gate";
import { AnalysisQueueRunner } from "@/components/incident/analysis-queue-runner";
import { IntroProvider } from "@/components/splash/intro";
// Importing @/i18n initialises i18next synchronously, so the first frame has the right language.
import { useLanguage } from "@/i18n";
// Applies the saved Appearance setting (light / dark / system) before the first frame.
import "@/theme/appearance";
import { clerkPublishableKey } from "@/lib/auth/config";
import {
  encryptLegacyEvidence,
  sweepOrphanFiles,
} from "@/lib/incidents/repository";
import { secureServerCopies } from "@/lib/incidents/analysis";
import { onRelock } from "@/lib/security/evidence-lock";
import { closeAllEvidence, getKeyring } from "@/lib/vault/vault";
import { launchedForCapture } from "@/lib/fast-access/launch";
import { startPendingCallReports } from "@/lib/fast-access/pending-calls";
import { startFastAccessSync } from "@/lib/fast-access/sync";
import { startRegionDetection } from "@/lib/region/detect";
import { protectAppSwitcher } from "@/lib/security/app-switcher";
import { getSavedLanguage, useLaunchFlow } from "@/lib/launch/launch-flow";
import { usePalette } from "@/theme/use-palette";

// iOS: blur the app in the app switcher, from the very first frame.
protectAppSwitcher();
// Evidence is stored encrypted; readable copies exist only while it's
// unlocked: none survive a relock or a previous run.
closeAllEvidence();
onRelock(closeAllEvidence);
// The keyring is read from the keychain once, before any save needs it.
getKeyring().catch((error) =>
  Sentry.captureException(error, { tags: { feature: "vault" } }),
);
// Background work: region detection (by the time onboarding ends, the
// emergency strip has the numbers for where the phone is) and keeping quick
// actions, widgets, controls and tiles in step with the language and numbers.
// From the first second, unless a shortcut opened the app for the camera:
// then the camera starts alone and this waits. The strip shows the numbers
// already known meanwhile.
const CAPTURE_LAUNCH_DEFER_MS = 4000;
function startBackgroundWork() {
  startRegionDetection();
  startFastAccessSync();
  // Calls made from a widget, control or tile while the app was closed.
  startPendingCallReports();
}
if (launchedForCapture)
  setTimeout(startBackgroundWork, CAPTURE_LAUNCH_DEFER_MS);
else startBackgroundWork();

// A few seconds after launch, off the critical path: remove evidence files a
// crash may have left without a database row.
const ORPHAN_SWEEP_DELAY_MS = 5000;
// Remembers the first day the app was used (the rating prompt waits a few days).
noteAppUse();

function RootLayout() {
  const flow = useLaunchFlow();

  useEffect(() => {
    const id = setTimeout(() => {
      // Files saved before encryption are encrypted first, then strays swept.
      encryptLegacyEvidence()
        .catch((error) =>
          Sentry.captureException(error, { tags: { feature: "vault" } }),
        )
        .then(() => sweepOrphanFiles())
        .catch((error) =>
          Sentry.captureException(error, { tags: { feature: "orphan-sweep" } }),
        );
    }, ORPHAN_SWEEP_DELAY_MS);
    return () => clearTimeout(id);
  }, []);
  const { direction } = useLanguage();
  const { scheme, palette } = usePalette();

  return (
    <IntroProvider>
      {/* Switching between LTR and RTL applies live: navigation through
          LocaleProvider, content through the `direction` style. */}
      <LocaleProvider direction={direction}>
        <GestureHandlerRootView
          style={{ flex: 1, direction, backgroundColor: palette.canvas }}
        >
          <StatusBar style={scheme === "dark" ? "light" : "dark"} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: palette.canvas },
            }}
          >
            {/* Fast-access call link (widgets, controls, tiles, quick
                actions): outside the guards, so it works during onboarding. */}
            <Stack.Screen
              name="call"
              options={{
                presentation: "transparentModal",
                animation: "none",
                contentStyle: { backgroundColor: "transparent" },
              }}
            />
            {/* The camera: above the tabs, so it's full screen with no tab
                bar, and outside the guards, so a shortcut opens it even
                before onboarding is finished (the disclaimer comes before
                the first save). From a shortcut (`instant`) it's simply
                there: no slide-up (src/lib/fast-access/links.ts). */}
            <Stack.Screen
              name="record"
              options={({ route }) => ({
                presentation: "fullScreenModal",
                animation: (route.params as { instant?: string } | undefined)
                  ?.instant
                  ? "none"
                  : "slide_from_bottom",
                contentStyle: { backgroundColor: palette.camera },
              })}
            />
            {/* The disclaimer alone: before saving a capture made during
                onboarding, or after its text changed. Needs an answer. */}
            <Stack.Screen
              name="disclaimer-update"
              options={{
                presentation: "formSheet",
                sheetAllowedDetents: "fitToContents",
                sheetGrabberVisible: false,
                sheetCornerRadius: 28,
                gestureEnabled: false,
                contentStyle: { backgroundColor: palette.sheet },
              }}
            />
            {/* "How it works", from Settings and from the onboarding intro
                screens: outside the guards, so both flows can open it. */}
            <Stack.Screen
              name="demo"
              options={{ presentation: "fullScreenModal" }}
            />
            {/* The server no longer serves this build: outside the guards,
                so it can open from anywhere, onboarding included. */}
            <Stack.Screen
              name="update-app"
              options={{ presentation: "fullScreenModal" }}
            />
            {/* Groups add nothing to the URL, so the router's default fallback
                would resolve back to the blocked "/". Redirect explicitly. */}
            <Stack.Protected guard={flow === "first"} redirectTo="/">
              <Stack.Screen name="(onboarding)" />
            </Stack.Protected>
            <Stack.Protected
              guard={flow === "home"}
              // Killed mid-onboarding after picking a language: resume at the first intro screen.
              redirectTo={getSavedLanguage() ? "/capture" : "/language"}
            >
              <Stack.Screen name="(app)" />
              {/* Opened when an action needs an account; recording never does. */}
              <Stack.Screen
                name="sign-in"
                options={{ presentation: "modal", gestureEnabled: true }}
              />
              <Stack.Screen name="profile" />
              {/* Over Profile: verify the email with a code, then a new password. */}
              <Stack.Screen name="change-password" />
              {/* Plan & credits over Profile (same screen as in Settings). */}
              <Stack.Screen name="plan" />
              {/* Plans (RevenueCat paywall) and AI credit packs: opened by a
                  paid action or from Plan & credits, never on launch. */}
              <Stack.Screen
                name="paywall"
                options={{ presentation: "fullScreenModal" }}
              />
              <Stack.Screen
                name="credits"
                options={{
                  presentation: "modal",
                  contentStyle: { backgroundColor: palette.sheet },
                }}
              />
              {/* How AI credits work: from the paywall and every cost line. */}
              <Stack.Screen
                name="credits-info"
                options={{
                  presentation: "modal",
                  contentStyle: { backgroundColor: palette.sheet },
                }}
              />
              <Stack.Screen
                name="delete-account"
                options={{
                  presentation: "formSheet",
                  sheetAllowedDetents: "fitToContents",
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 28,
                  contentStyle: { backgroundColor: palette.sheet },
                }}
              />
              {/* Report a problem with something in the app (Sentry feedback). */}
              <Stack.Screen
                name="report-problem"
                options={{
                  presentation: "formSheet",
                  sheetAllowedDetents: "fitToContents",
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 28,
                  contentStyle: { backgroundColor: palette.sheet },
                }}
              />
              {/* Add or edit one emergency number (Settings → Emergency numbers). */}
              <Stack.Screen
                name="emergency-number"
                options={{
                  presentation: "formSheet",
                  sheetAllowedDetents: "fitToContents",
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 28,
                  contentStyle: { backgroundColor: palette.sheet },
                }}
              />
              {/* An incident's details and evidence: pushed over the tabs. */}
              <Stack.Screen name="incident/[id]/index" />
              <Stack.Screen name="incident/[id]/evidence" />
              {/* Evidence history: the chain of custody, device + server. */}
              <Stack.Screen name="incident/[id]/custody" />
              <Stack.Screen name="incident/[id]/report" />
              {/* Next steps (Steps 6–7): the plan, one action, nearby help, a document. */}
              <Stack.Screen name="incident/[id]/guidance" />
              <Stack.Screen name="incident/[id]/action/[type]" />
              <Stack.Screen name="incident/[id]/nearby" />
              {/* Next steps: its questions, and what's behind the plan. */}
              <Stack.Screen name="incident/[id]/questions" />
              <Stack.Screen name="incident/[id]/plan-info" />
              {/* Nearby help → a point chosen on a map (iOS, Apple Maps). */}
              <Stack.Screen
                name="incident/[id]/pick-place"
                options={{ presentation: "fullScreenModal" }}
              />
              <Stack.Screen name="incident/[id]/document/[kind]" />
              {/* Where it happened: the country whose procedures apply. */}
              <Stack.Screen
                name="incident/[id]/jurisdiction"
                options={{
                  presentation: "modal",
                  contentStyle: { backgroundColor: palette.sheet },
                }}
              />
              {/* Share the report: export as PDF or send by email. */}
              <Stack.Screen
                name="incident/[id]/share"
                options={{
                  presentation: "formSheet",
                  sheetAllowedDetents: "fitToContents",
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 28,
                  contentStyle: { backgroundColor: palette.sheet },
                }}
              />
              <Stack.Screen
                name="incident/[id]/media/[evidenceId]"
                options={{
                  presentation: "fullScreenModal",
                  animation: "fade",
                  contentStyle: { backgroundColor: palette.camera },
                }}
              />
            </Stack.Protected>
          </Stack>
          {/* Short feedback for main actions, above every screen. */}
          <ToastHost />
          <UpdateRequiredGate />
        </GestureHandlerRootView>
      </LocaleProvider>
    </IntroProvider>
  );
}

/**
 * Signed in: once per account, incidents sent before encryption are sent
 * again so the server swaps any readable copy for the encrypted one.
 * Starts a little after launch, off the critical path.
 */
function SecureServerCopies() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const getToken = useGetToken();
  const { language } = useLanguage();
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return;
    const id = setTimeout(() => {
      secureServerCopies(() => getToken(), userId, language).catch((error) =>
        Sentry.captureException(error, { tags: { feature: "vault" } }),
      );
    }, SECURE_COPIES_DELAY_MS);
    return () => clearTimeout(id);
  }, [getToken, isLoaded, isSignedIn, language, userId]);
  return null;
}
const SECURE_COPIES_DELAY_MS = 8000;

/** Signed in: the disclaimer accepted on this device goes on the account. */
function DisclaimerSync() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const getToken = useGetToken();
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return;
    void syncDisclaimerAcceptance(getToken, userId);
  }, [getToken, isLoaded, isSignedIn, userId]);
  return null;
}

/** Errors reported to Sentry carry the Clerk user id (never email or name). */
function SentryUser() {
  const { isLoaded, userId } = useAuth();
  useEffect(() => {
    if (isLoaded) setSentryUser(userId ?? null);
  }, [isLoaded, userId]);
  return null;
}

// Fails fast, with instructions, if the publishable key is missing.
const publishableKey = clerkPublishableKey();

function App() {
  return (
    // Session tokens live in the device's encrypted secure storage.
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <SentryUser />
      <SecureServerCopies />
      <DisclaimerSync />
      <AnalysisQueueRunner />
      <PushSetup />
      <BillingSetup />
      <RootLayout />
    </ClerkProvider>
  );
}

export default Sentry.wrap(App);

// A screen that crashes shows "Something went wrong · Try again" in place,
// with its header and the tabs still there; a crash in a layout, the same
// screen over everything (src/components/feedback/error-screen.tsx).
export const unstable_settings = { screenErrorBoundary: ScreenErrorBoundary };
export const ErrorBoundary = RootErrorBoundary;
