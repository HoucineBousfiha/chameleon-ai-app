import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import {
  Badge,
  ContentText,
  LinkButton,
} from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import type { Evidence } from "@/lib/incidents/repository";
import { useVideoThumbnail } from "@/lib/media/use-video-thumbnail";
import { useEvidenceFile } from "@/lib/vault/vault";
import type { EvidenceEntry, Observation } from "@/lib/reports/model";
import {
  evidenceName,
  formatClock,
  formatOffset,
} from "@/lib/reports/presentation";
import { usePalette } from "@/theme/use-palette";

// Key moments as a timeline (design/AI-report-enhaced-version.png): when it
// happened (device clock, approximate inside a recording), what was seen
// or heard, and the frame of the original at that moment.

const THUMB_W = 104;
const THUMB_H = 72;

/** Device clock time of a moment: capture time + offset into the recording. */
function momentTime(o: Observation, e: EvidenceEntry | undefined) {
  if (!e) return null;
  if (e.kind === "photo") return { iso: e.capturedAt, approximate: false };
  if (o.startSec == null) return null;
  return {
    iso: new Date(Date.parse(e.capturedAt) + o.startSec * 1000).toISOString(),
    approximate: true,
  };
}

function Thumb({
  media,
  atSec,
  label,
  onPress,
}: {
  media: Evidence;
  atSec: number | null;
  label: string;
  onPress: () => void;
}) {
  const { palette } = usePalette();
  const isVideo = media.kind === "video";
  // Stored encrypted: shown from this session's readable copy.
  const { uri } = useEvidenceFile(media);
  const frame = useVideoThumbnail(
    isVideo ? uri : null,
    Math.max(0.3, atSec ?? 0),
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="overflow-hidden rounded-[12px] bg-control active:opacity-80 dark:bg-control-dark"
      style={{ width: THUMB_W, height: THUMB_H }}
    >
      {(isVideo ? !frame : !uri) ? (
        <View className="absolute inset-0">
          <Skeleton width={THUMB_W} height={THUMB_H} radius={0} />
        </View>
      ) : null}
      <Image
        source={isVideo ? frame : uri ? { uri } : null}
        style={{ width: THUMB_W, height: THUMB_H }}
        contentFit="cover"
        transition={150}
        accessible={false}
      />
      {isVideo ? (
        <>
          <View className="absolute inset-0 items-center justify-center">
            <View className="h-8 w-8 items-center justify-center rounded-full bg-scrim">
              <SymbolView
                name={{ ios: "play.fill", android: "play_arrow" }}
                size={14}
                tintColor={palette.onElectric}
              />
            </View>
          </View>
          {atSec != null ? (
            <View className="absolute bottom-1 end-1 rounded-[6px] bg-scrim px-1.5 py-0.5">
              <AppText
                script="latin"
                weight="semibold"
                className="text-[11px] text-on-electric dark:text-on-electric"
              >
                {formatOffset(atSec)}
              </AppText>
            </View>
          ) : null}
        </>
      ) : null}
    </Pressable>
  );
}

export function KeyMoments({
  moments,
  evidence,
  media,
  onOpen,
}: {
  moments: Observation[];
  evidence: Map<string, EvidenceEntry>;
  /** Originals on this device, to show and open. */
  media: Map<string, Evidence>;
  onOpen: (o: Observation) => void;
}) {
  const { t } = useTranslation();
  const { locale } = useLanguage();

  // In the order they happened.
  const ordered = [...moments].sort((a, b) => {
    const ta = momentTime(
      a,
      a.evidenceId ? evidence.get(a.evidenceId) : undefined,
    );
    const tb = momentTime(
      b,
      b.evidenceId ? evidence.get(b.evidenceId) : undefined,
    );
    return (
      (ta ? Date.parse(ta.iso) : Infinity) -
      (tb ? Date.parse(tb.iso) : Infinity)
    );
  });

  return (
    <View className="mt-3">
      {ordered.map((o, i) => {
        const e = o.evidenceId ? evidence.get(o.evidenceId) : undefined;
        const local = o.evidenceId ? media.get(o.evidenceId) : undefined;
        const time = momentTime(o, e);
        const last = i === ordered.length - 1;
        const name = e ? evidenceName(t, e) : null;
        const viewLabel =
          e?.kind === "photo" ? t("report.viewPhoto") : t("report.viewClip");

        return (
          <View key={o.id} className="flex-row">
            {/* The rail: a dot per moment, joined by a line. */}
            <View className="w-5 items-center">
              <View className="mt-1 h-3.5 w-3.5 items-center justify-center rounded-full bg-select dark:bg-select-dark">
                <View className="h-2 w-2 rounded-full bg-electric dark:bg-electric-dark" />
              </View>
              {last ? null : (
                <View className="mt-1 w-[2px] flex-1 bg-line dark:bg-line-dark" />
              )}
            </View>

            <View
              className={`flex-1 flex-row gap-3 ps-3 ${last ? "" : "pb-6"}`}
            >
              <View className="flex-1 gap-1.5">
                <View className="flex-row flex-wrap items-center gap-2">
                  {time ? (
                    <AppText
                      weight="semibold"
                      className="text-[14px] text-ink dark:text-ink-dark"
                    >
                      {time.approximate
                        ? t("report.approximately", {
                            time: formatClock(time.iso, locale),
                          })
                        : formatClock(time.iso, locale)}
                    </AppText>
                  ) : null}
                  <Badge
                    label={t(`report.basis.${o.basis}`)}
                    tone={
                      o.basis === "observed" ? "observed" : "interpretation"
                    }
                  />
                </View>
                <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                  {o.description}
                </ContentText>
                {local ? (
                  <LinkButton
                    label={viewLabel}
                    icon={
                      e?.kind === "photo"
                        ? { ios: "photo", android: "photo" }
                        : {
                            ios: "play.rectangle.fill",
                            android: "smart_display",
                          }
                    }
                    onPress={() => onOpen(o)}
                  />
                ) : name ? (
                  <AppText
                    className="text-[13px] text-muted dark:text-muted-dark"
                    style={{ textAlign: "left" }}
                  >
                    {name}
                  </AppText>
                ) : null}
              </View>
              {local && local.kind !== "voice" ? (
                <Thumb
                  media={local}
                  atSec={o.startSec}
                  label={`${viewLabel}, ${name ?? ""}`}
                  onPress={() => onOpen(o)}
                />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
