import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";

import { AppText } from "@/components/ui/app-text";
import type { ReportRefs, ReportTarget } from "@/lib/feedback/report";
import { usePalette } from "@/theme/use-palette";

/**
 * "⚑ Report a problem with this report": a quiet link under AI content and
 * other things people may need to flag. Opens the report sheet.
 */
export function ReportLink({
  target,
  refs = {},
  align = "center",
}: {
  target: Exclude<ReportTarget, "app">;
  refs?: ReportRefs;
  align?: "center" | "start";
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const params = Object.fromEntries(
    Object.entries(refs).filter(
      ([, v]) => typeof v === "string" && v.length > 0,
    ),
  ) as Record<string, string>;

  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      onPress={() =>
        router.push({
          pathname: "/report-problem",
          params: { target, ...params },
        })
      }
      className={`min-h-10 flex-row items-center gap-1.5 py-2 active:opacity-60 ${
        align === "center" ? "self-center" : "self-start"
      }`}
    >
      <SymbolView
        name={{ ios: "flag", android: "flag" }}
        size={13}
        tintColor={palette.muted}
      />
      <AppText
        weight="medium"
        className="text-[13px] text-muted dark:text-muted-dark"
      >
        {t(`reportProblem.link.${target}`)}
      </AppText>
    </Pressable>
  );
}
