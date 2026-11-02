import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useVideoThumbnail } from "@/lib/media/use-video-thumbnail";
import { useEvidenceFile, type VaultItem } from "@/lib/vault/vault";
import { usePalette } from "@/theme/use-palette";

export type LastCaptureInfo = { item: VaultItem; kind: "photo" | "video" };

/**
 * The last thing saved, with how many were saved this session: proof at a
 * glance that the evidence is kept. Tapping it finishes (Done), like the
 * photo thumbnail of a phone's camera.
 */
export function LastCapture({
  capture,
  count,
  disabled,
  onPress,
}: {
  capture: LastCaptureInfo | null;
  count: number;
  disabled: boolean;
  onPress: () => void;
}) {
  const { palette } = usePalette();
  // Stored encrypted: shown from this session's readable copy.
  const { uri } = useEvidenceFile(capture?.item);
  const thumbnail = useVideoThumbnail(capture?.kind === "video" ? uri : null);

  // Same width as the flip button's slot, so the shutter stays centred.
  if (!capture) return <View className="w-[60px]" />;

  return (
    <LastCaptureFrame count={count} disabled={disabled} onPress={onPress}>
      <Image
        source={capture.kind === "video" ? thumbnail : uri ? { uri } : null}
        // expo-image takes no className: border in style.
        style={{
          width: 50,
          height: 50,
          borderRadius: 14,
          borderWidth: 2,
          borderColor: palette.onElectric,
        }}
        contentFit="cover"
        transition={150}
        accessible={false}
      />
    </LastCaptureFrame>
  );
}

/** The button around the thumbnail: the count on it, "Done" under it. */
export function LastCaptureFrame({
  count,
  disabled,
  onPress,
  children,
}: {
  count: number;
  disabled: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("record.doneA11y", { count })}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="w-[60px] items-center active:opacity-80"
      style={disabled ? { opacity: 0.5 } : undefined}
    >
      <View>
        {children}
        <View className="absolute -end-1.5 -top-1.5 h-6 min-w-6 items-center justify-center rounded-full bg-electric px-1.5">
          <AppText
            weight="bold"
            script="latin"
            className="text-[12px] text-on-electric"
          >
            {count}
          </AppText>
        </View>
      </View>
      <View className="mt-1.5 flex-row items-center gap-1">
        <SymbolView
          name={{ ios: "checkmark", android: "check" }}
          size={11}
          tintColor={palette.onElectric}
        />
        <AppText weight="semibold" className="text-[12px] text-on-electric">
          {t("record.done")}
        </AppText>
      </View>
    </Pressable>
  );
}
