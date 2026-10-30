import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration } from "@/lib/incidents/presentation";
import type { Evidence } from "@/lib/incidents/repository";
import { useVideoThumbnail } from "@/lib/media/use-video-thumbnail";
import { useEvidenceFile } from "@/lib/vault/vault";
import { usePalette } from "@/theme/use-palette";

// The report's evidence row (design/ai-report-screen-ui.png): up to three
// thumbnails of the originals on this phone, the last one showing how many
// more there are. Tap to open the original.

const SHOWN = 3;

function Thumb({
  incidentId,
  item,
  more,
  label,
}: {
  incidentId: string;
  item: Evidence;
  more: number;
  label: string;
}) {
  const { palette } = usePalette();
  // Stored encrypted: shown from this session's readable copy.
  const { uri } = useEvidenceFile(item);
  const thumbnail = useVideoThumbnail(item.kind === "video" ? uri : null);
  const isVideo = item.kind === "video";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() =>
        router.push({
          pathname: "/incident/[id]/media/[evidenceId]",
          params: { id: incidentId, evidenceId: item.id },
        })
      }
      className="h-[104px] flex-1 overflow-hidden rounded-[14px] bg-control active:opacity-80 dark:bg-control-dark"
    >
      {(isVideo ? !thumbnail : !uri) ? (
        <View className="absolute inset-0">
          <Skeleton height={104} radius={0} />
        </View>
      ) : null}
      <Image
        source={isVideo ? thumbnail : uri ? { uri } : null}
        style={{ width: "100%", height: "100%" }}
        contentFit="cover"
        accessible={false}
      />
      {isVideo && more === 0 ? (
        <View className="absolute inset-0 items-center justify-center">
          <View className="h-10 w-10 items-center justify-center rounded-full bg-scrim">
            <SymbolView
              name={{ ios: "play.fill", android: "play_arrow" }}
              size={18}
              tintColor={palette.onElectric}
            />
          </View>
        </View>
      ) : null}
      {isVideo && item.durationMs != null && more === 0 ? (
        <View className="absolute bottom-1.5 end-1.5 rounded-[6px] bg-scrim px-1.5 py-0.5">
          <AppText
            script="latin"
            weight="semibold"
            className="text-[12px] text-on-electric dark:text-on-electric"
          >
            {formatDuration(item.durationMs)}
          </AppText>
        </View>
      ) : null}
      {more > 0 ? (
        <View className="absolute inset-0 items-center justify-center bg-scrim">
          <AppText
            script="latin"
            weight="bold"
            className="text-[22px] text-on-electric dark:text-on-electric"
          >
            {`+${more}`}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

export function EvidenceStrip({
  incidentId,
  media,
}: {
  incidentId: string;
  media: Evidence[];
}) {
  const { t } = useTranslation();
  if (media.length === 0) return null;
  const shown = media.slice(0, SHOWN);
  const more = media.length - shown.length;
  let videos = 0;
  let photos = 0;
  return (
    <View className="flex-row gap-2.5">
      {shown.map((item, i) => {
        const index = item.kind === "video" ? ++videos : ++photos;
        return (
          <Thumb
            key={item.id}
            incidentId={incidentId}
            item={item}
            more={i === shown.length - 1 ? more : 0}
            label={t("report.openEvidence", {
              evidence: t(`report.evidenceName.${item.kind}`, { index }),
            })}
          />
        );
      })}
    </View>
  );
}
