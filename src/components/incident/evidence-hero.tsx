import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Pressable,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration } from "@/lib/incidents/presentation";
import type { Evidence } from "@/lib/incidents/repository";
import { useVideoThumbnail } from "@/lib/media/use-video-thumbnail";
import { useEvidenceFile } from "@/lib/vault/vault";
import { usePalette } from "@/theme/use-palette";

const HEIGHT = 210;

/**
 * The incident's photos and videos (design: the media card at the top of
 * "Add details"). Swipe between items, tap to view, Edit to manage them.
 */
export function EvidenceHero({
  incidentId,
  media,
}: {
  incidentId: string;
  media: Evidence[];
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);

  if (media.length === 0) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          router.push({ pathname: "/record", params: { incidentId } })
        }
        className="items-center justify-center gap-2 rounded-[18px] border border-dashed border-control bg-sheet active:opacity-80 dark:border-control-dark dark:bg-sheet-dark"
        style={{ height: HEIGHT }}
      >
        <SymbolView
          name={{ ios: "camera.fill", android: "add_a_photo" }}
          size={28}
          tintColor={palette.electric}
        />
        <AppText
          weight="semibold"
          className="text-[15px] text-electric dark:text-electric-dark"
        >
          {t("details.media.add")}
        </AppText>
      </Pressable>
    );
  }

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width === 0) return;
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(Math.min(Math.max(next, 0), media.length - 1));
  };

  return (
    <View
      className="overflow-hidden rounded-[18px]"
      style={{ height: HEIGHT, backgroundColor: palette.camera }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <FlatList
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          data={media}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          onScroll={onScroll}
          scrollEventThrottle={32}
          renderItem={({ item }) => (
            <MediaTile incidentId={incidentId} item={item} width={width} />
          )}
        />
      ) : null}

      {media.length > 1 ? (
        <View
          className="absolute end-3 top-3 rounded-full bg-scrim px-2.5 py-1"
          pointerEvents="none"
        >
          <AppText
            weight="semibold"
            script="latin"
            className="text-[12px] text-on-electric"
          >
            {t("details.media.position", {
              current: index + 1,
              total: media.length,
            })}
          </AppText>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("details.media.edit")}
        onPress={() => router.push(`/incident/${incidentId}/evidence`)}
        className="absolute bottom-3 end-3 flex-row items-center gap-1.5 rounded-full bg-scrim px-3 py-1.5 active:opacity-80"
      >
        <SymbolView
          name={{ ios: "pencil", android: "edit" }}
          size={14}
          tintColor={palette.onElectric}
        />
        <AppText weight="semibold" className="text-[14px] text-on-electric">
          {t("details.media.edit")}
        </AppText>
      </Pressable>
    </View>
  );
}

function MediaTile({
  incidentId,
  item,
  width,
}: {
  incidentId: string;
  item: Evidence;
  width: number;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  // Stored encrypted: shown from this session's readable copy.
  const { uri } = useEvidenceFile(item);
  const thumbnail = useVideoThumbnail(item.kind === "video" ? uri : null);
  const isVideo = item.kind === "video";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        isVideo ? t("details.media.play") : t("details.media.viewPhoto")
      }
      onPress={() => router.push(`/incident/${incidentId}/media/${item.id}`)}
      style={{ width, height: HEIGHT }}
    >
      {(isVideo ? !thumbnail : !uri) ? (
        <View className="absolute inset-0">
          <Skeleton width={width} height={HEIGHT} radius={0} />
        </View>
      ) : null}
      <Image
        source={isVideo ? thumbnail : uri ? { uri } : null}
        style={{ width, height: HEIGHT }}
        contentFit="cover"
        transition={150}
        accessible={false}
      />
      {isVideo ? (
        <>
          <View className="absolute inset-0 items-center justify-center">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-scrim">
              <SymbolView
                name={{ ios: "play.fill", android: "play_arrow" }}
                size={26}
                tintColor={palette.onElectric}
              />
            </View>
          </View>
          {item.durationMs != null ? (
            <View className="absolute bottom-3 start-3 rounded-full bg-scrim px-2.5 py-1">
              <AppText
                weight="semibold"
                script="latin"
                className="text-[13px] text-on-electric"
              >
                {formatDuration(item.durationMs)}
              </AppText>
            </View>
          ) : null}
        </>
      ) : null}
    </Pressable>
  );
}
