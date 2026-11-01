import type { ErrorBoundaryProps } from "expo-router";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Sentry } from "@/lib/sentry";
import { usePalette } from "@/theme/use-palette";

// What a screen shows when it crashes, instead of a white screen. The
// error goes to Sentry once (name and stack only: what the screen held
// stays out of it, as everywhere). "Try again" renders the screen afresh;
// "Go to Home" leaves it. Used for every screen (unstable_settings in the
// root layout, so headers and tabs stay in place) and, without Home, for
// a crash in the layouts themselves.

export function ScreenErrorBoundary(props: ErrorBoundaryProps) {
  return <ErrorScreen {...props} canGoHome />;
}

export function RootErrorBoundary(props: ErrorBoundaryProps) {
  return <ErrorScreen {...props} canGoHome={false} />;
}

function ErrorScreen({
  error,
  retry,
  canGoHome,
}: ErrorBoundaryProps & { canGoHome: boolean }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    Sentry.captureException(error, {
      tags: { feature: "error-boundary" },
      level: "fatal",
    });
  }, [error]);

  return (
    <View className="flex-1 items-center justify-center bg-canvas px-8 dark:bg-canvas-dark">
      <SymbolView
        name={{ ios: "exclamationmark.triangle", android: "warning" }}
        size={44}
        tintColor={palette.muted}
      />
      <AppText
        weight="bold"
        accessibilityRole="header"
        className="mt-5 text-center text-[22px] text-ink dark:text-ink-dark"
      >
        {t("errorScreen.title")}
      </AppText>
      <AppText className="mt-2 text-center text-[15px] leading-[22px] text-muted dark:text-muted-dark">
        {t("errorScreen.body")}
      </AppText>
      <View className="mt-8 w-full">
        <PrimaryButton
          label={t("errorScreen.retry")}
          busy={retrying}
          onPress={() => {
            setRetrying(true);
            void retry().finally(() => setRetrying(false));
          }}
        />
      </View>
      {canGoHome ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace("/")}
          hitSlop={8}
          className="mt-4 px-4 py-2"
        >
          <AppText
            weight="semibold"
            className="text-[16px] text-electric dark:text-electric-dark"
          >
            {t("errorScreen.home")}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
