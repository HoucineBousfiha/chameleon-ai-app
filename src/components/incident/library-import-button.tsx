import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Pulse } from "@/components/ui/skeleton";
import { useLibraryImport } from "@/lib/incidents/import-media";
import { usePalette } from "@/theme/use-palette";

/** Height of the Home variant, margin included (Home fits it in its layout). */
export const HOME_IMPORT_HEIGHT = 12 + 36;

/**
 * Adds photos and videos already on the device (src/lib/incidents/
 * import-media.ts). Home: a quiet pill under the Record eye, for a new
 * incident. Incident: a dashed row under its media, to add more.
 * While saving, the label stays and the real count follows it.
 */
export function LibraryImportButton({
  incidentId,
  existing,
  onAdded,
  variant = "incident",
}: {
  incidentId: string | null;
  /** Files the incident already has (media and voice note). */
  existing: number;
  onAdded?: (incidentId: string) => void;
  variant?: "home" | "incident";
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { start, busy, progress } = useLibraryImport({
    incidentId,
    existing,
    onAdded,
  });
  const label = t("import.button");
  const count =
    progress && progress.total > 1
      ? t("import.progress", { done: progress.done, total: progress.total })
      : null;
  const home = variant === "home";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? `${label}, ${count}` : label}
      accessibilityHint={t("import.hint")}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={() => void start()}
      className={
        home
          ? "mt-3 h-9 flex-row items-center justify-center self-center rounded-full border border-line bg-sheet px-4 active:opacity-70 dark:border-line-dark dark:bg-sheet-dark"
          : "mt-3 h-[44px] flex-row items-center justify-center rounded-full border border-dashed border-control active:opacity-70 dark:border-control-dark"
      }
    >
      <Pulse active={busy} className="flex-row items-center gap-2">
        <SymbolView
          name={{ ios: "photo.on.rectangle", android: "photo_library" }}
          size={home ? 15 : 16}
          tintColor={home ? palette.electric : palette.muted}
        />
        <AppText
          weight="semibold"
          className={
            home
              ? "text-[14px] text-electric dark:text-electric-dark"
              : "text-[14px] text-muted dark:text-muted-dark"
          }
        >
          {label}
        </AppText>
        {count ? (
          <AppText
            weight="medium"
            className="text-[13px] text-muted dark:text-muted-dark"
          >
            {count}
          </AppText>
        ) : null}
      </Pulse>
    </Pressable>
  );
}
