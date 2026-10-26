// Must stay the first import so Sentry is initialized before anything else runs.
import { Sentry } from "@/lib/sentry";

import "../global.css";

import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useState } from "react";
import { View } from "react-native";

import { AnimatedSplash } from "@/components/splash/AnimatedSplash";
import { SplashProvider } from "@/components/splash/splash-target";

// Keep the native splash up until AnimatedSplash has drawn its identical first frame.
SplashScreen.preventAutoHideAsync();

function RootLayout() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <SplashProvider>
      <View className="flex-1">
        <Stack />
        {showSplash && <AnimatedSplash onFinish={() => setShowSplash(false)} />}
      </View>
    </SplashProvider>
  );
}

export default Sentry.wrap(RootLayout);
