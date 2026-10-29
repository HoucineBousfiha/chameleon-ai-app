import { Stack } from "expo-router";
import { useState } from "react";

import { getSavedLanguage } from "@/lib/launch/launch-flow";
import { useFastAccessRouting } from "@/lib/fast-access/launch";
import { usePalette } from "@/theme/use-palette";

// language → capture (intro 1) → guide (intro 2) → disclaimer (sheet) → Home
export default function OnboardingLayout() {
  const { palette } = usePalette();
  // App icon quick actions and iOS controls: open what was picked.
  useFastAccessRouting();
  // The first declared screen is the entry. Killed mid-onboarding after
  // picking a language: resume at the first intro screen.
  const [resumeAtIntro] = useState(() => getSavedLanguage() !== null);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {resumeAtIntro ? <Stack.Screen name="capture" /> : null}
      <Stack.Screen
        name="language"
        // Reached from the intro's back button with replace(): animate it as a pop.
        options={{ animationTypeForReplace: "pop" }}
      />
      {resumeAtIntro ? null : <Stack.Screen name="capture" />}
      <Stack.Screen name="guide" />
      <Stack.Screen
        name="disclaimer"
        options={{
          presentation: "formSheet",
          sheetAllowedDetents: "fitToContents",
          sheetGrabberVisible: true,
          sheetCornerRadius: 28,
          contentStyle: { backgroundColor: palette.sheet },
        }}
      />
    </Stack>
  );
}
