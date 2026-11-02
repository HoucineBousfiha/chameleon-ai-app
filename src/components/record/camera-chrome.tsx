import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmergencyStrip } from "@/components/emergency/emergency-strip";
import { CaptureTips } from "@/components/record/capture-tips";
import { AppText } from "@/components/ui/app-text";
import type { RecordMode } from "@/lib/fast-access/links";
import { haptic } from "@/lib/haptics";
import { usePalette } from "@/theme/use-palette";

export type CameraNotice = "saved" | "failed" | "limit" | null;
/** The parts of the camera's controls a caller can point at. */
export type CameraPart = "close" | "tools" | "modes" | "shutter" | "finish" | "strip";

// Free plan (PLAN.md): 60 s clips. Pro (5 min) comes with RevenueCat.
export const MAX_VIDEO_SECONDS = 60;

function formatElapsed(ms: number) {
  const total = Math.floor(ms / 1000);
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/**
 * Everything drawn over the camera's picture: close, timer, light and tips,
 * notices, mode, shutter, flip and the emergency numbers. The record screen
 * and the onboarding's practice both draw this, so what people practise on is
 * what they'll get on the day.
 */
export function CameraChrome({
  mode,
  recording,
  elapsedMs,
  ending,
  hasMicrophone,
  light,
  lowStorage = false,
  saving,
  notice,
  zoomed = false,
  shutterDisabled,
  tipsOpen,
  leading,
  flipDisabled,
  onClose,
  onToggleLight,
  onOpenTips,
  onCloseTips,
  onResetZoom,
  onSelectMode,
  onShutter,
  onFlip,
  part = (_, node) => node,
}: {
  mode: RecordMode;
  recording: boolean;
  elapsedMs: number;
  /** Close to the clip limit: the timer turns red. */
  ending: boolean;
  hasMicrophone: boolean;
  light: boolean;
  lowStorage?: boolean;
  saving: boolean;
  notice: CameraNotice;
  zoomed?: boolean;
  shutterDisabled: boolean;
  tipsOpen: boolean;
  /** Beside the shutter: the last capture, or the gallery before the first. */
  leading: ReactNode;
  flipDisabled: boolean;
  onClose: () => void;
  onToggleLight: () => void;
  onOpenTips: () => void;
  onCloseTips: () => void;
  onResetZoom?: () => void;
  onSelectMode: (mode: RecordMode) => void;
  onShutter: () => void;
  onFlip: () => void;
  /** Wraps a part of the controls, e.g. to measure it. */
  part?: (name: CameraPart, node: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();

  const shutterLabel =
    mode === "photo"
      ? t("record.takePhoto")
      : recording
        ? t("record.stopRecording")
        : t("record.startRecording");

  const elapsed = formatElapsed(elapsedMs);
  const limit = formatElapsed(MAX_VIDEO_SECONDS * 1000);
  // Below the two stacked buttons (light, tips) on the right.
  const topBarBottom = insets.top + 8 + 44 * 2 + 12;

  return (
    <>
      {/* Top: close · recording timer · light, with tips under it */}
      <View
        className="flex-row items-start px-4"
        style={{ paddingTop: insets.top + 8 }}
      >
        {part(
          "close",
          <RoundButton
            icon={{ ios: "xmark", android: "close" }}
            label={t("record.close")}
            onPress={onClose}
          />,
        )}
        <View className="h-11 flex-1 items-center justify-center">
          {recording ? (
            <View
              accessible
              accessibilityLabel={t("record.elapsedOf", {
                time: elapsed,
                max: limit,
              })}
              className={`flex-row items-center gap-2 rounded-full px-3.5 py-1.5 ${
                ending ? "bg-danger" : "bg-scrim"
              }`}
            >
              <View
                className={`h-2.5 w-2.5 rounded-full ${
                  ending ? "bg-on-electric" : "bg-danger"
                }`}
              />
              <AppText
                weight="semibold"
                script="latin"
                className="text-[15px] text-on-electric"
              >
                {`${elapsed} / ${limit}`}
              </AppText>
            </View>
          ) : mode === "video" && !hasMicrophone ? (
            <View className="flex-row items-center gap-1.5 rounded-full bg-scrim px-3 py-1.5">
              <SymbolView
                name={{ ios: "mic.slash.fill", android: "mic_off" }}
                size={13}
                tintColor={palette.onElectric}
              />
              <AppText className="text-[13px] text-on-electric">
                {t("record.noSound")}
              </AppText>
            </View>
          ) : null}
        </View>
        {part(
          "tools",
          <View className="gap-3">
            <RoundButton
              icon={
                light
                  ? { ios: "bolt.fill", android: "flash_on" }
                  : { ios: "bolt.slash.fill", android: "flash_off" }
              }
              label={light ? t("record.lightOff") : t("record.lightOn")}
              onPress={onToggleLight}
            />
            <RoundButton
              icon={{ ios: "lightbulb", android: "lightbulb" }}
              label={t("record.tips.title")}
              onPress={onOpenTips}
            />
          </View>,
        )}
      </View>

      {/* Anything that needs attention: storage, saving, saved, limit. */}
      <View className="mt-3 items-center gap-2 px-4" pointerEvents="none">
        {lowStorage ? (
          <View className="flex-row items-center gap-1.5 rounded-full bg-danger px-3 py-1.5">
            <SymbolView
              name={{
                ios: "externaldrive.badge.exclamationmark",
                android: "sd_card_alert",
              }}
              size={13}
              tintColor={palette.onElectric}
            />
            <AppText className="text-[13px] text-on-electric">
              {t("record.lowStorage")}
            </AppText>
          </View>
        ) : null}
        {saving || notice ? (
          <View
            accessibilityLiveRegion="polite"
            className={`max-w-[92%] rounded-full px-4 py-2 ${
              notice === "failed" ? "bg-danger" : "bg-scrim"
            }`}
          >
            <AppText
              weight="semibold"
              className="text-center text-[14px] text-on-electric"
            >
              {saving && notice !== "limit"
                ? t("record.saving")
                : notice === "limit"
                  ? t("record.limitReached", { limit })
                  : notice === "saved"
                    ? t("record.saved")
                    : t("record.saveFailed")}
            </AppText>
          </View>
        ) : null}
      </View>

      <View className="flex-1" />

      {/* Bottom: zoom · mode · controls · emergency numbers */}
      <View
        className="px-4"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
      >
        {zoomed ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("record.zoomReset")}
            onPress={() => {
              haptic.tick();
              onResetZoom?.();
            }}
            className="mb-3 h-9 flex-row items-center gap-1.5 self-center rounded-full bg-scrim px-3.5 active:opacity-70"
          >
            <SymbolView
              name={{
                ios: "arrow.down.right.and.arrow.up.left",
                android: "zoom_out",
              }}
              size={13}
              tintColor={palette.onElectric}
            />
            <AppText
              weight="semibold"
              script="latin"
              className="text-[14px] text-on-electric"
            >
              1×
            </AppText>
          </Pressable>
        ) : null}

        <View className="mb-4 self-center">
          {part(
            "modes",
        <View className="flex-row rounded-full bg-scrim p-1">
          {(["video", "photo"] as const).map((option) => {
            const selected = option === mode;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: recording }}
                disabled={recording}
                onPress={() => {
                  if (option !== mode) haptic.tick();
                  onSelectMode(option);
                }}
                className={`rounded-full px-5 py-1.5 ${
                  selected ? "bg-electric" : ""
                }`}
              >
                <AppText
                  weight="semibold"
                  className="text-[15px] text-on-electric"
                >
                  {t(
                    option === "video"
                      ? "record.modeVideo"
                      : "record.modePhoto",
                  )}
                </AppText>
              </Pressable>
            );
          })}
        </View>,
          )}
        </View>

        <View className="mb-5 flex-row items-center justify-between px-4">
          {part("finish", leading)}
          {part(
            "shutter",
            <Shutter
              mode={mode}
              recording={recording}
              disabled={shutterDisabled}
              label={shutterLabel}
              onPress={onShutter}
            />,
          )}
          <View className="w-[60px] items-center">
            <RoundButton
              icon={{ ios: "camera.rotate", android: "cameraswitch" }}
              label={t("record.flipCamera")}
              // Flipping during a recording would end it.
              disabled={flipDisabled}
              onPress={() => {
                haptic.tick();
                onFlip();
              }}
            />
          </View>
        </View>

        {part("strip", <EmergencyStrip screen="record" />)}
      </View>

      {tipsOpen ? (
        <CaptureTips top={topBarBottom + 12} onClose={onCloseTips} />
      ) : null}
    </>
  );
}

export function RoundButton({
  icon,
  label,
  hint,
  onPress,
  disabled,
  busy = false,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  hint?: string;
  onPress: () => void;
  disabled?: boolean;
  /** Its action is running: not pressable, but not dimmed (it pulses). */
  busy?: boolean;
}) {
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      hitSlop={6}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-full bg-scrim active:opacity-70"
      style={disabled ? { opacity: 0.4 } : undefined}
    >
      <SymbolView name={icon} size={20} tintColor={palette.onElectric} />
    </Pressable>
  );
}

function Shutter({
  mode,
  recording,
  disabled,
  label,
  onPress,
}: {
  mode: RecordMode;
  recording: boolean;
  disabled: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="h-[80px] w-[80px] items-center justify-center rounded-full border-4 border-on-electric active:opacity-80"
      style={disabled ? { opacity: 0.5 } : undefined}
    >
      {mode === "photo" ? (
        <View className="h-[62px] w-[62px] rounded-full bg-on-electric" />
      ) : recording ? (
        <View className="h-[30px] w-[30px] rounded-[8px] bg-danger" />
      ) : (
        <View className="h-[62px] w-[62px] rounded-full bg-danger" />
      )}
    </Pressable>
  );
}
