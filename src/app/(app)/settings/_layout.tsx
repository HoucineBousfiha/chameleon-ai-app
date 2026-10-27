import { Stack } from "expo-router";

import { useStackScreenOptions } from "@/components/navigation/use-stack-screen-options";

// The Settings tab's own stack: Settings → Language (more screens later).
// Screens draw their own header (ScreenHeader: back chevron + title).
export default function SettingsLayout() {
  const screenOptions = useStackScreenOptions();

  return <Stack screenOptions={{ ...screenOptions, headerShown: false }} />;
}
