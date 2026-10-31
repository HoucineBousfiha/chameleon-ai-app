// Nearby help for one action: real places from a places provider (never
// from the AI), near a point the person chose and can see: where they are
// now, where the incident happened (saved on this device), or a place they
// type. Location is asked only when they tap "Use my location", once, with
// the reason; refusing it leaves the other two. Calls and directions open
// the device's own apps; nothing is shared or started for them.
import { useAuth } from "@clerk/expo";
import { useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ReportLink } from "@/components/feedback/report-link";
import { CAN_SHOW_MAP } from "@/components/incident/location-map";
import { ScreenHeader } from "@/components/navigation/screen-header";
import { SourceText } from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Pulse, Skeleton, SkeletonScreen, SkeletonText } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { findPlaces, geocode, useGuidance } from "@/lib/guidance/api";
import { pickPlaceOnMap } from "@/lib/guidance/map-pick";
import {
  ACTION_SPECS,
  isActionType,
  isPlaceCategory,
  type GeocodeResult,
  type Place,
  type PlacesResponse,
} from "@/lib/guidance/model";
import {
  PLACE_ICONS,
  callPlace,
  directionsUrl,
  formatDistance,
  formatDuration,
  openExternal,
  placeUrl,
} from "@/lib/guidance/presentation";
import { useIncident } from "@/lib/incidents/repository";
import { locateHere } from "@/lib/location";
import { goBack } from "@/lib/navigation";
import { showToast } from "@/lib/toast";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

type Mode = "me" | "incident" | "search";
type Point = { latitude: number; longitude: number; label: string | null; country: string | null };

const DEFAULT_RADIUS_M = 5000;
const MAX_RADIUS_M = 30_000;

function PlaceCard({
  place,
  why,
  closest,
  provider,
}: {
  place: Place;
  why: string;
  closest: boolean;
  provider: string;
}) {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const { palette } = usePalette();
  const hours =
    place.hours.kind === "open_now" || place.hours.kind === "closed_now"
      ? t(`guidance.places.hours.${place.hours.kind}`, { provider })
      : t(`guidance.places.hours.${place.hours.kind}`);
  const hourLines = place.hours.kind === "unknown" ? [] : place.hours.lines;

  const openMaps = async (url: string | null) => {
    if (!(await openExternal(url))) showToast(t("guidance.places.openFailed"), "error");
  };

  return (
    <View className="gap-2.5 rounded-[18px] border border-line bg-sheet px-4 py-3.5 dark:border-line-dark dark:bg-sheet-dark">
      <View className="flex-row items-start gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-full bg-select dark:bg-select-dark">
          <SymbolView name={PLACE_ICONS[place.category]} size={18} tintColor={palette.electric} />
        </View>
        <View className="flex-1 gap-1">
          <SourceText className="text-[16px] font-semibold leading-[22px] text-ink dark:text-ink-dark">
            {place.name}
          </SourceText>
          {place.address ? (
            <SourceText className="text-[13px] leading-[18px] text-muted dark:text-muted-dark">
              {place.address}
            </SourceText>
          ) : null}
        </View>
      </View>

      <View className="flex-row flex-wrap gap-1.5">
        {closest ? <Chip label={t("guidance.places.closest")} tone="accent" /> : null}
        {place.phone ? <Chip label={t("guidance.places.hasPhone")} /> : null}
        {place.emergency ? <Chip label={t("guidance.places.emergency")} /> : null}
      </View>

      <AppText className="text-[13px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
        {t("guidance.places.distance", { distance: formatDistance(place.distanceM, locale) })}
        {place.drivingS != null
          ? ` · ${t("guidance.places.byCar", { time: formatDuration(place.drivingS, locale) })}`
          : ""}
      </AppText>
      <View className="gap-0.5">
        <AppText className="text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {hours}
        </AppText>
        {hourLines.map((line, i) => (
          <SourceText key={i} className="text-[12px] text-muted dark:text-muted-dark">
            {line}
          </SourceText>
        ))}
      </View>
      <AppText className="text-[13px] leading-[18px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
        {why}
      </AppText>

      <View className="mt-1 flex-row gap-2">
        {place.phone ? (
          <CardButton
            icon={{ ios: "phone.fill", android: "call" }}
            label={t("guidance.places.call")}
            primary
            onPress={async () => {
              if (!(await callPlace(place.phone!))) showToast(t("guidance.places.callFailed"), "error");
            }}
          />
        ) : null}
        <CardButton
          icon={{ ios: "arrow.triangle.turn.up.right.diamond.fill", android: "directions" }}
          label={t("guidance.places.directions")}
          primary={!place.phone}
          onPress={() => void openMaps(directionsUrl(place))}
        />
        <CardButton
          icon={{ ios: "map", android: "map" }}
          label={t("guidance.places.details")}
          onPress={() => void openMaps(placeUrl(place))}
        />
      </View>
      {place.website ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => void openMaps(place.website)}
          className="self-start active:opacity-60"
        >
          <AppText weight="semibold" className="text-[13px] text-electric dark:text-electric-dark">
            {t("guidance.places.website")}
          </AppText>
        </Pressable>
      ) : null}
      <ReportLink target="place" refs={{ placeId: place.id, provider: place.provider }} align="start" />
    </View>
  );
}

function Chip({ label, tone }: { label: string; tone?: "accent" }) {
  return (
    <View
      className={`rounded-full px-2.5 py-0.5 ${
        tone === "accent" ? "bg-select dark:bg-select-dark" : "border border-line dark:border-line-dark"
      }`}
    >
      <AppText
        weight="semibold"
        className={`text-[12px] ${tone === "accent" ? "text-electric dark:text-electric-dark" : "text-muted dark:text-muted-dark"}`}
      >
        {label}
      </AppText>
    </View>
  );
}

function CardButton({
  icon,
  label,
  primary,
  onPress,
}: {
  icon: Parameters<typeof SymbolView>[0]["name"];
  label: string;
  primary?: boolean;
  onPress: () => void;
}) {
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={`h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-full ${
        primary
          ? "bg-electric active:opacity-80 dark:bg-electric-dark"
          : "border border-line active:bg-select dark:border-line-dark dark:active:bg-select-dark"
      }`}
    >
      <SymbolView name={icon} size={15} tintColor={primary ? palette.onElectric : palette.electric} />
      <AppText
        weight="semibold"
        numberOfLines={1}
        className={`text-[14px] ${primary ? "text-on-electric dark:text-on-electric-dark" : "text-ink dark:text-ink-dark"}`}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function PlacesSkeleton() {
  return (
    <SkeletonScreen>
      <View className="mt-4 gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <View key={i} className="gap-2.5 rounded-[18px] border border-line px-4 py-3.5 dark:border-line-dark">
            <View className="flex-row gap-3">
              <Skeleton width={40} height={40} radius={20} />
              <View className="flex-1 gap-2">
                <SkeletonText lines={2} lineHeight={13} />
              </View>
            </View>
            <SkeletonText lines={2} lineHeight={12} />
            <Skeleton height={40} radius={20} />
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}

export default function NearbyScreen() {
  const { t } = useTranslation();
  const { language, locale, script, rtl } = useLanguage();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const params = useLocalSearchParams<{ id: string; action: string; category: string }>();
  const { incident } = useIncident(params.id);
  const { state: guidance } = useGuidance(params.id);
  const actionType = isActionType(params.action) ? params.action : null;
  const category =
    isPlaceCategory(params.category) &&
    actionType &&
    ACTION_SPECS[actionType].places.includes(params.category)
      ? params.category
      : null;
  const plan = guidance.kind === "loaded" ? guidance.view.plan : null;
  const actionTitle = plan?.actions.find((a) => a.type === actionType)?.title ?? "";

  const [mode, setMode] = useState<Mode | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationIssue, setLocationIssue] = useState<"denied" | "blocked" | "unavailable" | null>(null);
  const [query, setQuery] = useState("");
  const [geocoding, setGeocoding] = useState(false);
  const [candidates, setCandidates] = useState<GeocodeResult[] | null>(null);
  const [point, setPoint] = useState<Point | null>(null);
  const [radius, setRadius] = useState(DEFAULT_RADIUS_M);
  const [result, setResult] = useState<
    { kind: "loading" } | { kind: "failed" } | { kind: "loaded"; data: PlacesResponse } | null
  >(null);

  if (!category || !actionType) {
    return (
      <View className="flex-1 bg-canvas dark:bg-canvas-dark">
        <ScreenHeader title={t("guidance.places.title")} onBack={goBack} />
      </View>
    );
  }

  const search = async (at: Point, radiusM: number) => {
    setPoint(at);
    setRadius(radiusM);
    setResult({ kind: "loading" });
    const data = await findPlaces(() => getToken(), {
      incidentId: params.id,
      actionType,
      category,
      latitude: at.latitude,
      longitude: at.longitude,
      radiusM,
      language,
      country: at.country ?? plan?.jurisdiction.country ?? null,
    });
    setResult(data ? { kind: "loaded", data } : { kind: "failed" });
  };

  const locateMe = async () => {
    setMode("me");
    setLocating(true);
    setLocationIssue(null);
    const located = await locateHere({ ask: true });
    setLocating(false);
    if (!located.ok) {
      setLocationIssue(located.reason);
      setMode("search");
      return;
    }
    // Only the point leaves this screen (rounded on the server); not saved.
    void search(
      { latitude: located.location.latitude, longitude: located.location.longitude, label: null, country: null },
      DEFAULT_RADIUS_M,
    );
  };

  const searchNearIncident = () => {
    const loc = incident?.location;
    if (!loc) return;
    setMode("incident");
    void search(
      { latitude: loc.latitude, longitude: loc.longitude, label: loc.city, country: null },
      DEFAULT_RADIUS_M,
    );
  };

  // iOS: a point picked on Apple Maps, starting from the last searched
  // point or the incident's place.
  const chooseOnMap = async () => {
    const start = point ?? incident?.location ?? null;
    const picked = await pickPlaceOnMap(
      params.id,
      start ? { latitude: start.latitude, longitude: start.longitude } : null,
    );
    if (!picked) return;
    setCandidates(null);
    void search(
      { ...picked, label: t("guidance.places.mapPoint"), country: null },
      DEFAULT_RADIUS_M,
    );
  };

  const runGeocode = async () => {
    if (query.trim().length < 2) return;
    setGeocoding(true);
    const found = await geocode(
      () => getToken(),
      query.trim(),
      language,
      plan?.jurisdiction.country ?? null,
    );
    setGeocoding(false);
    if (!found) {
      showToast(t("guidance.places.failed"), "error");
      return;
    }
    setCandidates(found);
  };

  const basedOn =
    mode === "me"
      ? t("guidance.places.basedOn.me")
      : mode === "incident"
        ? t("guidance.places.basedOn.incident")
        : point?.label
          ? t("guidance.places.basedOn.search", { place: point.label.split(",")[0] })
          : null;
  const categoryLabel = t(`guidance.places.categories.${category}`);
  const why = t("guidance.places.why", { category: categoryLabel, action: actionTitle });
  const closestId =
    result?.kind === "loaded" && result.data.places.length > 0
      ? [...result.data.places].sort((a, b) => a.distanceM - b.distanceM)[0].id
      : null;

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={categoryLabel} onBack={goBack} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 + insets.bottom }}
      >
        {actionTitle ? (
          <AppText className="text-[14px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {t("guidance.places.for", { action: actionTitle })}
          </AppText>
        ) : null}

        {/* Where to search: always the person's explicit choice. */}
        <View className="mt-3 flex-row gap-2">
          {(["me", "incident", "search"] as const).map((m) => {
            const available = m !== "incident" || !!incident?.location;
            const selected = mode === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: !available, busy: m === "me" && locating }}
                disabled={!available || locating}
                onPress={() =>
                  m === "me" ? void locateMe() : m === "incident" ? searchNearIncident() : setMode("search")
                }
                className={`flex-1 items-center gap-1 rounded-[14px] border px-2 py-2.5 ${
                  selected
                    ? "border-electric bg-select dark:border-electric-dark dark:bg-select-dark"
                    : "border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
                }`}
                style={available ? undefined : { opacity: 0.4 }}
              >
                <Pulse active={m === "me" && locating} className="items-center gap-1">
                  <SymbolView
                    name={
                      m === "me"
                        ? { ios: "location.fill", android: "my_location" }
                        : m === "incident"
                          ? { ios: "mappin.and.ellipse", android: "place" }
                          : { ios: "magnifyingglass", android: "search" }
                    }
                    size={18}
                    tintColor={palette.electric}
                  />
                  <AppText weight="semibold" numberOfLines={2} className="text-center text-[13px] text-ink dark:text-ink-dark">
                    {t(`guidance.places.near.${m}`)}
                  </AppText>
                </Pulse>
              </Pressable>
            );
          })}
        </View>
        {mode === null || (mode === "me" && locating) ? (
          <AppText className="mt-2 text-[12px] leading-[17px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {locating ? t("guidance.places.locating") : t("guidance.places.locationWhy")}
          </AppText>
        ) : null}
        {!incident?.location && mode === null ? (
          <AppText className="mt-1 text-[12px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {t("guidance.places.noIncidentLocation")}
          </AppText>
        ) : null}

        {locationIssue ? (
          <View className="mt-3 gap-2 rounded-[14px] border border-line bg-sheet px-3.5 py-3 dark:border-line-dark dark:bg-sheet-dark">
            <AppText className="text-[14px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
              {locationIssue === "unavailable" ? t("guidance.places.unavailable") : t("guidance.places.denied")}
            </AppText>
            {locationIssue === "blocked" ? (
              <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()} className="self-start active:opacity-60">
                <AppText weight="semibold" className="text-[14px] text-electric dark:text-electric-dark">
                  {t("common.openSettings")}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {mode === "search" ? (
          <View className="mt-3 gap-2">
            <View className="flex-row gap-2">
              <TextInput
                accessibilityLabel={t("guidance.places.searchPlaceholder")}
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={() => void runGeocode()}
                returnKeyType="search"
                placeholder={t("guidance.places.searchPlaceholder")}
                placeholderTextColor={palette.muted}
                className="h-11 flex-1 rounded-[12px] border border-line bg-sheet px-3 text-[15px] text-ink dark:border-line-dark dark:bg-sheet-dark dark:text-ink-dark"
                style={{ fontFamily: fontFamily(script, "regular"), textAlign: rtl ? "right" : "left" }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ busy: geocoding }}
                disabled={geocoding}
                onPress={() => void runGeocode()}
                className="h-11 items-center justify-center rounded-[12px] bg-electric px-4 active:opacity-80 dark:bg-electric-dark"
              >
                <Pulse active={geocoding}>
                  <AppText weight="semibold" className="text-[15px] text-on-electric dark:text-on-electric-dark">
                    {t("guidance.places.searchButton")}
                  </AppText>
                </Pulse>
              </Pressable>
            </View>
            {CAN_SHOW_MAP ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void chooseOnMap()}
                className="h-11 flex-row items-center justify-center gap-2 rounded-[12px] border border-line bg-sheet active:bg-select dark:border-line-dark dark:bg-sheet-dark dark:active:bg-select-dark"
              >
                <SymbolView name={{ ios: "map", android: "map" }} size={17} tintColor={palette.electric} />
                <AppText weight="semibold" className="text-[15px] text-electric dark:text-electric-dark">
                  {t("guidance.places.mapButton")}
                </AppText>
              </Pressable>
            ) : null}
            {candidates?.length === 0 ? (
              <AppText className="text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                {t("guidance.places.noMatches")}
              </AppText>
            ) : null}
            {candidates?.map((c, i) => (
              <Pressable
                key={`${c.latitude},${c.longitude},${i}`}
                accessibilityRole="button"
                onPress={() => {
                  setCandidates(null);
                  void search({ latitude: c.latitude, longitude: c.longitude, label: c.label, country: c.country }, DEFAULT_RADIUS_M);
                }}
                className="rounded-[12px] border border-line bg-sheet px-3 py-2.5 active:bg-select dark:border-line-dark dark:bg-sheet-dark dark:active:bg-select-dark"
              >
                <SourceText className="text-[14px] leading-[19px] text-ink dark:text-ink-dark">{c.label}</SourceText>
              </Pressable>
            ))}
          </View>
        ) : null}

        {result ? (
          <View className="mt-5 gap-3">
            {basedOn ? (
              <AppText weight="bold" accessibilityRole="header" className="text-[17px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {basedOn}
              </AppText>
            ) : null}
            {result.kind === "loading" ? <PlacesSkeleton /> : null}
            {result.kind === "failed" ? (
              <View className="gap-3 rounded-[16px] border border-line bg-sheet px-4 py-4 dark:border-line-dark dark:bg-sheet-dark">
                <AppText className="text-[14px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                  {t("guidance.places.failed")}
                </AppText>
                {point ? (
                  <PrimaryButton label={t("guidance.places.retry")} onPress={() => void search(point, radius)} />
                ) : null}
              </View>
            ) : null}
            {result.kind === "loaded" ? (
              result.data.places.length === 0 ? (
                <View className="gap-2 rounded-[16px] border border-line bg-sheet px-4 py-4 dark:border-line-dark dark:bg-sheet-dark">
                  <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                    {t("guidance.places.noneTitle", { category: categoryLabel })}
                  </AppText>
                  <AppText className="text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                    {t("guidance.places.noneBody", { distance: formatDistance(result.data.radiusM, locale) })}
                  </AppText>
                  {point && radius < MAX_RADIUS_M ? (
                    <PrimaryButton
                      label={t("guidance.places.widen")}
                      onPress={() => void search(point, Math.min(radius * 3, MAX_RADIUS_M))}
                    />
                  ) : null}
                </View>
              ) : (
                <>
                  <AppText className="text-[13px] leading-[18px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                    {t("guidance.places.caution")}
                  </AppText>
                  {result.data.places.map((place) => (
                    <PlaceCard
                      key={place.id}
                      place={place}
                      why={why}
                      closest={place.id === closestId}
                      provider={result.data.attribution}
                    />
                  ))}
                  {point && radius < MAX_RADIUS_M ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void search(point, Math.min(radius * 3, MAX_RADIUS_M))}
                      className="h-11 items-center justify-center rounded-full border border-line active:bg-select dark:border-line-dark dark:active:bg-select-dark"
                    >
                      <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark">
                        {t("guidance.places.widen")}
                      </AppText>
                    </Pressable>
                  ) : null}
                </>
              )
            ) : null}
            {result.kind === "loaded" ? (
              <AppText className="text-[12px] leading-[17px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                {t("guidance.places.dataNote", { provider: result.data.attribution })}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
