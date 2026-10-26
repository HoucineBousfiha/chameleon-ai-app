import { Stack } from "expo-router";
import { useState } from "react";

import { getSavedLanguage } from "@/lib/launch/launch-flow";

export default function OnboardingLayout() {
  // The first declared screen is the entry. Killed mid-onboarding after
  // picking a language: resume at the intro.
  const [resumeAtIntro] = useState(() => getSavedLanguage() !== null);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {resumeAtIntro ? <Stack.Screen name="intro" /> : null}
      <Stack.Screen name="language" />
      {resumeAtIntro ? null : <Stack.Screen name="intro" />}
    </Stack>
  );
}
