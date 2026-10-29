import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

/**
 * A closed-by-default card row for detail people rarely need (all
 * findings, transcripts, evidence list): the report stays short, the detail
 * stays one tap away.
 */
export function Disclosure({
  title,
  icon,
  count,
  children,
}: {
  title: string;
  icon: SymbolViewProps["name"];
  count?: number;
  children: ReactNode;
}) {
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <View className="overflow-hidden rounded-[16px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={count != null ? `${title}, ${count}` : title}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        className="flex-row items-center gap-3 px-4 py-3.5 active:bg-select dark:active:bg-select-dark"
      >
        <SymbolView name={icon} size={18} tintColor={palette.electric} />
        <AppText
          weight="semibold"
          className="flex-1 text-[15px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {title}
        </AppText>
        {count != null ? (
          <View className="min-w-[24px] items-center rounded-full bg-canvas px-2 py-0.5 dark:bg-canvas-dark">
            <AppText
              weight="semibold"
              script="latin"
              className="text-[12px] text-muted dark:text-muted-dark"
            >
              {String(count)}
            </AppText>
          </View>
        ) : null}
        {/* Points down when open, in both directions (RTL mirrors it). */}
        <View
          style={{
            transform: [{ rotate: open ? (rtl ? "-90deg" : "90deg") : "0deg" }],
          }}
        >
          <ChevronForwardIcon size={14} color={palette.muted} rtl={rtl} />
        </View>
      </Pressable>
      {open ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          className="border-t border-line px-4 pb-2 dark:border-line-dark"
        >
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}
