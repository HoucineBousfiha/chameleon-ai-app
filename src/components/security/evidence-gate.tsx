import { useIsFocused } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useEvidenceScreenPrivacy } from "@/lib/security/app-switcher";
import {
  unlockEvidence,
  useEvidenceAccess,
} from "@/lib/security/evidence-lock";
import { usePalette } from "@/theme/use-palette";

/**
 * Shows its children (evidence) only once unlocked. Locked, it asks for Face
 * ID / fingerprint / passcode right away (once per visit), and offers an
 * Unlock button if that was cancelled. Relocking (app sent to the background)
 * unmounts the evidence at once.
 */
export function EvidenceGate({
  incidentId,
  tone = "canvas",
  children,
}: {
  incidentId: string;
  /** "camera": light text on the dark viewer background. */
  tone?: "canvas" | "camera";
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const allowed = useEvidenceAccess(incidentId);
  const focused = useIsFocused();
  const prompted = useRef(false);

  const unlock = () =>
    unlockEvidence({
      message: t("security.prompt"),
      cancel: t("common.cancel"),
    });

  useEffect(() => {
    if (allowed) {
      // Relocked later in this visit: ask again.
      prompted.current = false;
      return;
    }
    if (!focused || prompted.current) return;
    prompted.current = true;
    void unlockEvidence({
      message: t("security.prompt"),
      cancel: t("common.cancel"),
    });
  }, [allowed, focused, t]);

  if (allowed) return <PrivateContent>{children}</PrivateContent>;

  const onCamera = tone === "camera";
  return (
    <View className="flex-1 items-center justify-center px-10">
      <View
        className={`h-16 w-16 items-center justify-center rounded-full ${
          onCamera ? "bg-scrim" : "bg-select dark:bg-select-dark"
        }`}
      >
        <SymbolView
          name={{ ios: "lock.fill", android: "lock" }}
          size={28}
          tintColor={onCamera ? palette.onElectric : palette.electric}
        />
      </View>
      <AppText
        weight="bold"
        accessibilityRole="header"
        className={`mt-4 text-center text-[20px] ${
          onCamera ? "text-on-electric" : "text-ink dark:text-ink-dark"
        }`}
      >
        {t("security.lockedTitle")}
      </AppText>
      <AppText
        className={`mt-2 text-center text-[15px] leading-[22px] ${
          onCamera ? "text-on-electric" : "text-muted dark:text-muted-dark"
        }`}
        style={onCamera ? { opacity: 0.8 } : undefined}
      >
        {t("security.lockedBody")}
      </AppText>
      <View className="mt-6 self-stretch">
        <PrimaryButton
          label={t("security.unlock")}
          onPress={() => void unlock()}
        />
      </View>
    </View>
  );
}

/** Evidence on screen: hidden from Android's recents and screenshots. */
function PrivateContent({ children }: { children: ReactNode }) {
  useEvidenceScreenPrivacy();
  return <>{children}</>;
}
