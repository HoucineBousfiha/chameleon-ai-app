import type { ComponentType } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { usePalette } from "@/theme/use-palette";

type FeatureRowProps = {
  icon: ComponentType<{ size?: number; color: string }>;
  label: string;
};

/** An icon chip plus one short line: a key point of an intro screen. */
export function FeatureRow({ icon: Icon, label }: FeatureRowProps) {
  const { palette } = usePalette();

  return (
    <View className="flex-row items-center gap-4">
      <View className="h-10 w-10 items-center justify-center rounded-full bg-select dark:bg-select-dark">
        <Icon size={20} color={palette.electric} />
      </View>
      <AppText
        weight="medium"
        className="flex-1 text-[16px] leading-[22px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left" }}
      >
        {label}
      </AppText>
    </View>
  );
}
