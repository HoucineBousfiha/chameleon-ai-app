import { router } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StoryPlayer } from "@/components/demo/story/story-player";
import { OrganicBackground } from "@/components/splash/organic-background";

/**
 * "How it works": a short story played on a mock of the app. Sara's car is
 * hit at a junction, and we follow her taps from Record to a statement sent
 * to her insurer. Opened from Settings and from the onboarding intro
 * screens, so it lives outside the launch-flow guards.
 */
export default function DemoScreen() {
  const insets = useSafeAreaInsets();

  const close = () => {
    if (router.canGoBack()) router.back();
  };

  return (
    <View
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }}
    >
      <OrganicBackground flow="home" />
      <StoryPlayer onClose={close} />
    </View>
  );
}
