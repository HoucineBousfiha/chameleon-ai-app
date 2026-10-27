import { Children, Fragment, type ReactNode } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";

/**
 * A titled group of settings rows on one card, with hairline dividers
 * between rows (inset past the icons, like iOS grouped lists).
 */
export function SettingsSection({
  title,
  footer,
  children,
}: {
  title?: string;
  /** Small explanatory text under the card. */
  footer?: string;
  children: ReactNode;
}) {
  const rows = Children.toArray(children).filter(Boolean);

  return (
    <View className="mb-7">
      {title ? (
        <AppText
          weight="semibold"
          accessibilityRole="header"
          className="mb-2 px-4 text-[13px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {title}
        </AppText>
      ) : null}

      <View className="overflow-hidden rounded-[18px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? (
              <View className="ms-[60px] h-px bg-line dark:bg-line-dark" />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>

      {footer ? (
        <AppText
          className="mt-2 px-4 text-[13px] leading-[18px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}
