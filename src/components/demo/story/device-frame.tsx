import type { ReactNode, RefObject } from "react";
import { View, type HostInstance } from "react-native";

import { usePalette } from "@/theme/use-palette";

/** Bezel width and corner radius of the frame, in mock-screen points. */
const BEZEL = 12;
const RADIUS = 52;

/**
 * A device drawn around a mock screen. The screen is laid out at the real
 * window size (so app components look exactly as they do in the app), then
 * scaled down to fit `maxWidth` × `maxHeight`.
 */
export function DeviceFrame({
  screen,
  maxWidth,
  maxHeight,
  rootRef,
  bare = false,
  children,
}: {
  screen: { width: number; height: number };
  /** No bezel or camera cut-out: a plain rounded card (the opening scene). */
  bare?: boolean;
  maxWidth: number;
  maxHeight: number;
  rootRef: RefObject<HostInstance | null>;
  children: ReactNode;
}) {
  const { palette } = usePalette();
  const bezel = bare ? 0 : BEZEL;
  const outerW = screen.width + bezel * 2;
  const outerH = screen.height + bezel * 2;
  const scale = Math.min(maxWidth / outerW, maxHeight / outerH);

  return (
    <View
      style={{ width: outerW * scale, height: outerH * scale }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      <View
        style={{
          position: "absolute",
          width: outerW,
          height: outerH,
          left: (outerW * scale - outerW) / 2,
          top: (outerH * scale - outerH) / 2,
          transform: [{ scale }],
          borderRadius: RADIUS + bezel,
          padding: bezel,
          // A black device in both themes, outlined so it stands out on dark.
          backgroundColor: bare ? palette.line : palette.camera,
          borderWidth: bare ? 0 : 2,
          borderColor: palette.control,
        }}
      >
        <View
          ref={rootRef}
          collapsable={false}
          className="bg-canvas dark:bg-canvas-dark"
          style={{
            width: screen.width,
            height: screen.height,
            borderRadius: RADIUS,
            overflow: "hidden",
          }}
        >
          {children}
          {/* Camera cut-out, over every screen. */}
          {bare ? null : (
            <View
              style={{
                position: "absolute",
                top: 12,
                alignSelf: "center",
                width: 112,
                height: 32,
                borderRadius: 16,
                backgroundColor: palette.camera,
              }}
            />
          )}
        </View>
      </View>
    </View>
  );
}
