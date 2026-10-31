import { router } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ExplainerPlayer } from "@/components/demo/explainer/player";
import { OrganicBackground } from "@/components/splash/organic-background";

/**
 * "How it works": eight short animated chapters on what happens behind the
 * screen, from a recording becoming evidence to help one tap away. Opened
 * from Settings and from the onboarding intro screens, so it lives outside
 * the launch-flow guards.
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
      <ExplainerPlayer onClose={close} />
    </View>
  );
}
