import type { ReactNode } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";

/**
 * A flat page section: bold heading, optional one-line helper, divided from
 * the previous section by a hairline (design/AI-report-enhaced-version.png).
 * Shared by the AI report and Add details so both read the same way.
 */
export function PageSection({
  title,
  tag,
  note,
  children,
}: {
  title: string;
  /** A small pill after the title, e.g. "Optional". */
  tag?: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <View className="mt-5 border-t border-line pt-5 dark:border-line-dark">
      <View className="flex-row items-center gap-2">
        <AppText
          weight="bold"
          accessibilityRole="header"
          accessibilityLabel={tag ? `${title}, ${tag}` : undefined}
          className="text-[18px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {title}
        </AppText>
        {tag ? (
          <View className="rounded-full bg-select px-2.5 py-0.5 dark:bg-select-dark">
            <AppText
              weight="semibold"
              className="text-[12px] text-electric dark:text-electric-dark"
            >
              {tag}
            </AppText>
          </View>
        ) : null}
      </View>
      {note ? (
        <AppText
          className="mt-1 text-[13px] leading-[19px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {note}
        </AppText>
      ) : null}
      <View className="mt-1">{children}</View>
    </View>
  );
}
