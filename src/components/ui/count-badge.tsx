import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";

/** Above this, the badge says "99+". */
const MAX = 99;

/** `count` as a badge reads it, in the app's locale ("3", "99+"). */
export function formatCount(count: number, locale: string) {
  const n = new Intl.NumberFormat(locale);
  return count > MAX ? `${n.format(MAX)}+` : n.format(count);
}

/** A small count pill (e.g. unread notifications). Nothing at zero. */
export function CountBadge({ count }: { count: number }) {
  const { locale } = useLanguage();
  if (count <= 0) return null;
  return (
    <View className="h-[22px] min-w-[22px] items-center justify-center rounded-full bg-electric px-1.5 dark:bg-electric-dark">
      <AppText
        weight="bold"
        className="text-[12px] leading-[16px] text-on-electric dark:text-on-electric-dark"
      >
        {formatCount(count, locale)}
      </AppText>
    </View>
  );
}
