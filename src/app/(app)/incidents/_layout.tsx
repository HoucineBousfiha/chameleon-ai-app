import { Stack } from "expo-router";

import { useStackScreenOptions } from "@/components/navigation/use-stack-screen-options";

// The Incidents tab's own stack. Like Settings, screens draw their own header
// (ScreenHeader: back chevron + title).
export default function IncidentsLayout() {
  const screenOptions = useStackScreenOptions();

  return <Stack screenOptions={{ ...screenOptions, headerShown: false }} />;
}
