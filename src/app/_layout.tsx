// Must stay the first import so Sentry is initialized before anything else runs.
import { Sentry } from "@/lib/sentry";

import "../global.css";

import { LocaleProvider, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { IntroProvider } from "@/components/splash/intro";
// Importing @/i18n initialises i18next synchronously, so the first frame has the right language.
import { useLanguage } from "@/i18n";
// Applies the saved Appearance setting (light / dark / system) before the first frame.
import "@/theme/appearance";
import { sweepOrphanFiles } from "@/lib/incidents/repository";
import { getSavedLanguage, useLaunchFlow } from "@/lib/launch/launch-flow";
import { usePalette } from "@/theme/use-palette";

// A few seconds after launch, off the critical path: remove evidence files a
// crash may have left without a database row.
const ORPHAN_SWEEP_DELAY_MS = 5000;

function RootLayout() {
  const flow = useLaunchFlow();

  useEffect(() => {
    const id = setTimeout(() => {
      sweepOrphanFiles().catch((error) =>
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
              {/* Above the tabs, so the camera is full screen with no tab bar. */}
              <Stack.Screen
                name="record"
                options={{
                  presentation: "fullScreenModal",
                  animation: "slide_from_bottom",
                  contentStyle: { backgroundColor: palette.camera },
                }}
              />
              {/* An incident's details and evidence: pushed over the tabs. */}
              <Stack.Screen name="incident/[id]/index" />
              <Stack.Screen name="incident/[id]/evidence" />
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
        </GestureHandlerRootView>
      </LocaleProvider>
    </IntroProvider>
  );
}

export default Sentry.wrap(RootLayout);
