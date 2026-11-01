import { Stack } from "expo-router";
import { useEffect, useState } from "react";

import { preloadMascots, releaseMascots } from "@/components/onboarding/journey/kit";
import { getSavedLanguage } from "@/lib/launch/launch-flow";
import { useFastAccessRouting } from "@/lib/fast-access/launch";
import { usePalette } from "@/theme/use-palette";

// language → journey (the story, ending on the paywall), with the disclaimer
// as a sheet over it → Home
export default function OnboardingLayout() {
  const { palette } = usePalette();
  // App icon quick actions and iOS controls: open what was picked.
  useFastAccessRouting();
  // The first declared screen is the entry. Killed mid-onboarding after
  // picking a language: resume the journey where it was.
  const [resume] = useState(() => getSavedLanguage() !== null);
  // From the first second, so the mascots are in memory before the journey opens.
  useEffect(() => {
    preloadMascots();
    return releaseMascots;
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {resume ? <Stack.Screen name="journey" options={{ gestureEnabled: false }} /> : null}
      <Stack.Screen
        name="language"
        // Reached from the journey's back button with replace(): animate it as a pop.
        options={{ animationTypeForReplace: "pop" }}
      />
      {resume ? null : <Stack.Screen name="journey" options={{ gestureEnabled: false }} />}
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
