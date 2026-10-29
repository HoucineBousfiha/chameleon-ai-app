import type { ReactNode } from "react";
import { View } from "react-native";

import {
  Skeleton,
  SkeletonScreen,
  SkeletonText,
} from "@/components/ui/skeleton";

// The report while it's fetched: banner, summary, facts, evidence
// thumbnails and uncertainties, laid out like ReportBody's flat sections.

function Section({ children }: { children: ReactNode }) {
  return (
    <View className="mt-5 gap-3 border-t border-line pt-5 dark:border-line-dark">
      <Skeleton width="55%" height={18} radius={9} />
      {children}
    </View>
  );
}

function Finding() {
  return (
    <View className="gap-2 py-1">
      <View className="flex-row gap-1.5">
        <Skeleton width={72} height={20} radius={10} />
        <Skeleton width={96} height={20} radius={10} />
      </View>
      <SkeletonText lines={2} lineHeight={13} lastWidth="70%" />
    </View>
  );
}

export function ReportSkeleton() {
  return (
    <SkeletonScreen>
      <View className="mt-2">
        <Skeleton height={56} radius={16} />
      </View>

      <Section>
        <SkeletonText lines={3} lineHeight={15} lastWidth="45%" />
        <View className="flex-row gap-1.5">
          <Skeleton width={90} height={22} radius={11} />
          <Skeleton width={110} height={22} radius={11} />
        </View>
      </Section>

      <Section>
        <Finding />
        <Finding />
      </Section>

      <Section>
        <View className="flex-row gap-2.5">
          {[0, 1, 2].map((i) => (
            <View key={i} className="flex-1">
              <Skeleton height={104} radius={14} />
            </View>
          ))}
        </View>
      </Section>

      <Section>
        <SkeletonText lines={2} lineHeight={13} lastWidth="65%" />
      </Section>
    </SkeletonScreen>
  );
}
