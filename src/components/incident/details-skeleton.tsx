import type { ReactNode } from "react";
import { View } from "react-native";

import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";

// "Add details" while the incident loads from the device's database: the
// same blocks in the same places (media card, then the context, type and
// location sections), so nothing jumps when it appears.

function Section({ children }: { children: ReactNode }) {
  return (
    <View className="mt-5 gap-2 border-t border-line pt-5 dark:border-line-dark">
      <Skeleton width="45%" height={18} radius={9} />
      <Skeleton width="75%" height={12} radius={6} />
      <View className="mt-1">{children}</View>
    </View>
  );
}

export function IncidentDetailsSkeleton() {
  return (
    <SkeletonScreen>
      <View className="px-4">
        <Skeleton height={210} radius={18} />

        <Section>
          <Skeleton height={64} radius={16} />
          <View className="my-3 items-center">
            <Skeleton width={24} height={12} radius={6} />
          </View>
          <Skeleton height={110} radius={16} />
        </Section>
        <Section>
          <View className="flex-row flex-wrap gap-2">
            {[96, 80, 120, 104, 88].map((width, i) => (
              <Skeleton key={i} width={width} height={40} radius={20} />
            ))}
          </View>
        </Section>
        <Section>
          <Skeleton height={72} radius={16} />
        </Section>
      </View>
    </SkeletonScreen>
  );
}
