import { Stack } from "expo-router";

import { useStackScreenOptions } from "@/components/navigation/use-stack-screen-options";

// The Settings tab's own stack: Settings → Language, Plan & credits, …
// Screens draw their own header (ScreenHeader: back chevron + title).

// Settings is always the first screen of the tab: a link straight to one of
// its screens (an email's "Open Plan & credits") puts Settings under it, so
// back returns to Settings and the tab never stays on the inner screen.
export const unstable_settings = { initialRouteName: "index" };

export default function SettingsLayout() {
  const screenOptions = useStackScreenOptions();

  return <Stack screenOptions={{ ...screenOptions, headerShown: false }} />;
}
