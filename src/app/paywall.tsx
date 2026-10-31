// The subscription paywall (PLAN.md Phase 11), after
// design/paywell-ui-screen.png: a hero with the chameleon holding its
// shield in front of a globe, half hidden by the page's curved edge, its
// elbow resting on it and the shield and paws floating in front of it
// (design/paywall-reounded-ellbows.png,
// served from ImageKit), the promise, four
// features, a Yearly / Weekly switch and the two plans, then Continue and
// the store's terms. Follows the app's Light / Dark / System setting and its
// four languages with RTL.
//
// Honest by construction (docs/monetization.md): plans and prices come live
// from RevenueCat's "default" offering (the store's price, in the person's
// currency); the saving is computed from those prices against the weekly
// plan and shown only when real; what each plan includes (AI credits) comes
// from the server. Buying goes through the store's own sheet; afterwards
// the server re-reads RevenueCat: access and credits come from there.
import { useAuth } from "@clerk/expo";
import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import type { PurchasesPackage } from "react-native-purchases";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurMask, Canvas, Group, Path as SkiaPath, Skia } from "@shopify/react-native-skia";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { StatusPanel } from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { Pulse, Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { useGetToken } from "@/lib/auth/use-get-token";
import { refreshBilling, syncBilling } from "@/lib/billing/api";
import { useBillingFormat } from "@/lib/billing/format";
import { baseProductId, type BillingStatus, type Plan, type PlanInfo } from "@/lib/billing/model";
import {
  buyPackage,
  getOffering,
  purchasesAvailable,
  readyFor,
  restore,
} from "@/lib/billing/purchases";
import { haptic } from "@/lib/haptics";
import { appAssetUrl } from "@/lib/imagekit";
import { legalUrls } from "@/lib/legal";
import { showToast } from "@/lib/toast";
import { usePalette } from "@/theme/use-palette";

/** A plan the store offers, with what the server says it includes. */
type PlanOption = { pkg: PurchasesPackage; info: PlanInfo };

type State =
  | { kind: "loading" }
  | { kind: "ready"; plans: PlanOption[]; status: BillingStatus | null }
  | { kind: "unavailable" }
  | { kind: "not-in-build" };

const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

/**
 * design/paywall-reounded-ellbows.png (1672 × 941): the chameleon with its
 * shield, in front of a globe, elbows rounded so they rest on the surface.
 * Two layers on the same canvas: the picture with everything under the
 * surface's curve cleared, and the left arm (elbow to paw), the right paw
 * and the shield, traced, plus their soft dark shadow on the surface, drawn
 * in front: the elbow rests on the curve, the shield floats over the page.
 */
const ILLUSTRATION = "/app-assets/paywall/chameleon-elbows-base-v3.png";
const ILLUSTRATION_FRONT = "/app-assets/paywall/chameleon-elbows-front-v7.png";
/** Dark mode: the same layer with a softer edge and a deeper shadow. */
const ILLUSTRATION_FRONT_DARK = "/app-assets/paywall/chameleon-elbows-front-dark.png";
const ILLUSTRATION_W = 1672;
const ILLUSTRATION_H = 941;
/**
 * The surface's edge, in the picture's pixels (design): rounding down
 * steeply toward the bottom-left and meeting the arm's outer edge (so the
 * elbow rests on the surface, the body beside it hidden), behind the arm,
 * paws and shield, then rising through the globe. Two cubic segments,
 * joined behind the arm where the join can't be seen.
 */
const CURVE = [
  [-60, 980],
  [-10, 700],
  [280, 590],
  [640, 605],
  [1100, 650],
  [1460, 580],
  [1800, 350],
] as const;
/** The thin glowing line in the background, right of the shield (design). */
const RIBBON = [
  [1160, 630],
  [1350, 575],
  [1520, 470],
  [1760, 290],
] as const;
const WEEKS_PER_YEAR = 52;

const FEATURES: {
  key: "record" | "analysis" | "guidance" | "privacy";
  icon: SymbolViewProps["name"];
}[] = [
  { key: "record", icon: { ios: "camera.fill", android: "photo_camera" } },
  { key: "analysis", icon: { ios: "sparkles", android: "auto_awesome" } },
  { key: "guidance", icon: { ios: "mappin.and.ellipse", android: "location_on" } },
  { key: "privacy", icon: { ios: "checkmark.shield.fill", android: "verified_user" } },
];

export default function PaywallScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const getToken = useGetToken();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [picked, setPicked] = useState<Plan | null>(null);
  const [busy, setBusy] = useState<"buy" | "restore" | null>(null);

  const fetchPlans = useCallback(async (): Promise<State> => {
    if (!userId || !purchasesAvailable()) return { kind: "not-in-build" };
    const status = await refreshBilling(getToken);
    if (!(await readyFor(userId))) return { kind: "unavailable" };
    const offering = await getOffering(status?.offerings.subscriptions ?? "default");
    // Never another offering in its place: say it's unavailable instead.
    if (!offering || !status) return { kind: "unavailable" };
    const plans = status.plans
      .map((info) => ({
        info,
        pkg: offering.availablePackages.find((p) =>
          info.productIds.includes(baseProductId(p.product.identifier)),
        ),
      }))
      .filter((p): p is PlanOption => !!p.pkg)
      // Yearly first.
      .sort((a, b) => (a.info.plan === "yearly" ? -1 : b.info.plan === "yearly" ? 1 : 0));
    return plans.length ? { kind: "ready", plans, status } : { kind: "unavailable" };
  }, [getToken, userId]);

  // Purchases belong to an account: sign in first.
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      router.replace("/sign-in");
      return;
    }
    void fetchPlans().then(setState);
  }, [fetchPlans, isLoaded, isSignedIn]);

  const retry = () => {
    setState({ kind: "loading" });
    void fetchPlans().then(setState);
  };

  const plans = state.kind === "ready" ? state.plans : [];
  const current =
    state.kind === "ready" && state.status?.subscription?.active
      ? state.status.subscription.plan
      : null;
  // One plan on screen, chosen with the switch. Yearly first, unless it's
  // the plan the person already has.
  const shown =
    plans.find((p) => p.info.plan === picked) ??
    plans.find((p) => p.info.plan !== current) ??
    plans[0] ??
    null;
  const choice = shown && shown.info.plan !== current ? shown : null;
  const pick = (plan: Plan) => {
    if (plan === shown?.info.plan) return;
    haptic.tick();
    setPicked(plan);
  };

  /** After the store's sheet: the server checks with RevenueCat. */
  const confirm = async (message: string) => {
    const status = await syncBilling(getToken);
    if (status?.subscription?.active) {
      haptic.saved();
      showToast(message);
      close();
    } else {
      showToast(t("billing.toast.late"), "info");
    }
  };

  const buy = async () => {
    if (!choice) return;
    setBusy("buy");
    const outcome = await buyPackage(choice.pkg);
    if (outcome === "purchased") await confirm(t("billing.toast.subscribed"));
    else if (outcome === "pending") showToast(t("billing.toast.pending"), "info");
    else if (outcome === "failed") {
      haptic.failed();
      showToast(t("billing.toast.failed"), "error");
    }
    setBusy(null);
  };

  const restorePurchases = async () => {
    if (!userId) return;
    setBusy("restore");
    const restored = (await readyFor(userId)) && (await restore());
    if (restored) await confirm(t("billing.toast.restored"));
    else showToast(t("billing.toast.restoreFailed"), "error");
    setBusy(null);
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        bounces={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
      >
        <Hero />

        <View className="px-4 pt-5">
          <AppText
            weight="extrabold"
            accessibilityRole="header"
            className="text-center text-[32px] leading-[37px] text-ink dark:text-ink-dark"
            style={{ letterSpacing: -0.8 }}
          >
            {t("billing.paywall.title")}
          </AppText>
          <AppText className="mt-2 text-center text-[16px] leading-[22px] text-muted dark:text-muted-dark">
            {t("billing.paywall.subtitle")}
          </AppText>

          <FeatureGrid />

          {state.kind === "loading" ? (
            <PlansSkeleton />
          ) : state.kind !== "ready" ? (
            <StatusPanel
              icon={{ ios: "creditcard", android: "credit_card" }}
              title={t("billing.paywall.unavailableTitle")}
              body={
                state.kind === "not-in-build"
                  ? t("billing.paywall.notInThisBuild")
                  : t("billing.paywall.unavailableBody")
              }
              action={
                state.kind === "unavailable" ? { label: t("billing.retry"), onPress: retry } : undefined
              }
            />
          ) : (
            <>
              {plans.length > 1 ? (
                <PlanSwitch plans={plans} chosen={shown?.info.plan ?? null} onPick={pick} />
              ) : null}
              {shown ? (
                <PlanCard option={shown} plans={plans} current={shown.info.plan === current} />
              ) : null}
              <CreditsInfoButton />
              <ContinueButton
                disabled={!choice || busy === "restore"}
                busy={busy === "buy"}
                onPress={() => void buy()}
              />
            </>
          )}

          <Footer busy={busy} onRestore={() => void restorePurchases()} />
        </View>
      </ScrollView>

      <CloseButton top={insets.top} />
    </View>
  );
}

/**
 * The hero (design: top of the screen). Back to front: a light sweep, the
 * chameleon with the globe, the surface (the page itself) whose soft curved
 * edge hides the lower half of both, then the shield and the paws holding
 * it, floating in front of the curve with their soft shadow on the surface.
 * The edge is feathered and brightens toward white: a change of tone, not a
 * line, so the curve reads as passing behind the shield: only the edge
 * itself is bright (a fine line with a narrow glow), plus a thin glowing
 * line behind on the right (design).
 */
function Hero() {
  const { width } = useWindowDimensions();
  const { palette, scheme } = usePalette();
  const insets = useSafeAreaInsets();
  const dark = scheme === "dark";

  const artWidth = width * 0.95;
  const s = artWidth / ILLUSTRATION_W;
  const artHeight = ILLUSTRATION_H * s;
  const left = -width * 0.035;
  // Starts just under the status bar, as in the design.
  const top = insets.top + 8;
  // Tall enough for the whole curve (it reaches the left edge low down);
  // the title then starts over the surface, where the curve meets the left
  // edge (design), so the content below is pulled up by the difference.
  const height = top + 900 * s;
  const overlap = 100 * s;

  const { surfaceD, surface, lifted, edge, ribbon } = useMemo(() => {
    const px = (x: number) => left + x * s;
    const py = (y: number) => top + y * s;
    const pt = ([x, y]: readonly [number, number]) => `${px(x)} ${py(y)}`;
    const [p0, a1, a2, p1, b1, b2, p2] = CURVE;
    const pt2 = ([x, y]: readonly [number, number], dy: number) =>
      `${px(x)} ${py(y) + dy}`;
    const lineAt = (dy: number) =>
      `M-20 ${py(p0[1]) + dy} L${pt2(p0, dy)} C${pt2(a1, dy)} ${pt2(a2, dy)} ${pt2(p1, dy)} ` +
      `C${pt2(b1, dy)} ${pt2(b2, dy)} ${pt2(p2, dy)} L${width + 20} ${py(p2[1]) + dy}`;
    const line = lineAt(0);
    const [r0, r1, r2, r3] = RIBBON;
    const surfaceD = `${line} L${width + 20} ${height + 40} L-20 ${height + 40} Z`;
    return {
      surfaceD,
      surface: Skia.Path.MakeFromSVGString(surfaceD),
      // The surface lifted a little: its blurred copy is the shadow it
      // casts on the picture just above the edge.
      lifted: Skia.Path.MakeFromSVGString(
        `${lineAt(-4)} L${width + 20} ${height + 40} L-20 ${height + 40} Z`,
      ),
      edge: Skia.Path.MakeFromSVGString(line),
      ribbon: Skia.Path.MakeFromSVGString(`M${pt(r0)} C${pt(r1)} ${pt(r2)} ${pt(r3)}`),
    };
  }, [width, height, left, top, s]);

  // A solid colour with its own opacity: an rgba stop colour is drawn at
  // full strength by the SVG renderer (a bright band in dark mode).
  const glow = dark ? palette.electric : "#D6E3FF";
  const glowTop = dark ? 0.22 : 1;
  const glowBottom = dark ? 0 : 0.08;
  const box = { position: "absolute" as const, left, top, width: artWidth, height: artHeight };
  return (
    <View style={{ height, overflow: "hidden", marginBottom: -overlap }}>
      <Svg width={width} height={height} style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id="sweep" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={glow} stopOpacity={glowTop} />
            <Stop offset="1" stopColor={glow} stopOpacity={glowBottom} />
          </LinearGradient>
        </Defs>
        <Path d={`M0 0 H${width} V${height} H0 Z`} fill="url(#sweep)" />
        <Path
          d={`M0 ${height * 0.62} C${width * 0.3} ${height * 0.5}, ${width * 0.42} ${height * 0.2}, ${width * 0.55} 0 H0 Z`}
          fill={palette.sheet}
          opacity={dark ? 0.12 : 0.5}
        />
      </Svg>
      <Image
        source={appAssetUrl(ILLUSTRATION, { width: artWidth, format: "png" })}
        accessible={false}
        contentFit="contain"
        transition={200}
        style={box}
      />
      <Canvas style={{ position: "absolute", left: 0, top: 0, width, height }} pointerEvents="none">
        {/* Behind the surface: the glowing line right of the shield, and the
            soft shadow the surface casts on the picture above its edge. */}
        {ribbon ? (
          <SkiaPath
            path={ribbon}
            style="stroke"
            strokeWidth={2.5}
            strokeCap="round"
            color={dark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.9)"}
          >
            <BlurMask blur={0.8} style="normal" />
          </SkiaPath>
        ) : null}
        {lifted ? (
          <SkiaPath path={lifted} color={dark ? "rgba(0,0,0,0.7)" : "rgba(11,26,58,0.28)"}>
            <BlurMask blur={dark ? 11 : 7} style="normal" />
          </SkiaPath>
        ) : null}
      </Canvas>
      {/* The surface itself, in SVG: always drawn, in both themes. Exactly
          the page colour where the content starts (the title overlaps the
          hero's bottom), so there's no seam; it starts a little lighter
          (white in light mode) toward the curve. */}
      <Svg width={width} height={height} style={{ position: "absolute" }} pointerEvents="none">
        <Defs>
          <LinearGradient
            id="surface"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1={top + 600 * s}
            x2="0"
            y2={height - overlap}
          >
            <Stop offset="0" stopColor={dark ? "#1B2A52" : "#FFFFFF"} stopOpacity={1} />
            <Stop offset="1" stopColor={palette.canvas} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Path d={surfaceD} fill="url(#surface)" />
      </Svg>
      <Canvas style={{ position: "absolute", left: 0, top: 0, width, height }} pointerEvents="none">
        {surface && edge ? (
          <>
            {/* The lit lip: the surface is brightest along the curve, a band
                fading into the page, kept on the surface side only (clipped),
                so it never washes over the picture. */}
            <Group clip={surface}>
              <SkiaPath
                path={edge}
                style="stroke"
                strokeWidth={22}
                color={dark ? "rgba(150,180,255,0.14)" : "#FFFFFF"}
              >
                <BlurMask blur={7} style="normal" />
              </SkiaPath>
              <SkiaPath
                path={edge}
                style="stroke"
                strokeWidth={6}
                color={dark ? "rgba(170,195,255,0.16)" : "#FFFFFF"}
              >
                <BlurMask blur={2} style="normal" />
              </SkiaPath>
            </Group>
            <SkiaPath
              path={edge}
              style="stroke"
              strokeWidth={1.5}
              color={dark ? "rgba(170,200,255,0.45)" : "#FFFFFF"}
            />
          </>
        ) : null}
      </Canvas>
      <Image
        source={appAssetUrl(dark ? ILLUSTRATION_FRONT_DARK : ILLUSTRATION_FRONT, {
          width: artWidth,
          format: "png",
        })}
        accessible={false}
        contentFit="contain"
        transition={200}
        style={box}
      />
    </View>
  );
}

function CloseButton({ top }: { top: number }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("billing.close")}
      hitSlop={8}
      onPress={close}
      className="absolute end-5 h-11 w-11 items-center justify-center rounded-full bg-sheet active:opacity-80 dark:bg-sheet-dark"
      style={{
        top: top + 10,
        shadowColor: palette.shadow,
        shadowOpacity: 1,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
        elevation: 3,
      }}
    >
      <SymbolView name={{ ios: "xmark", android: "close" }} size={17} weight="semibold" tintColor={palette.ink} />
    </Pressable>
  );
}

function FeatureGrid() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const cell = (f: (typeof FEATURES)[number]) => (
    <View key={f.key} className="flex-1 flex-row items-center gap-2.5 px-3 py-3">
      <View className="h-9 w-9 items-center justify-center rounded-[12px] bg-select dark:bg-select-dark">
        <SymbolView name={f.icon} size={18} tintColor={palette.electric} />
      </View>
      <AppText
        weight="semibold"
        numberOfLines={2}
        className="flex-1 text-[14px] leading-[18px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left" }}
      >
        {t(`billing.paywall.features.${f.key}`)}
      </AppText>
    </View>
  );
  return (
    <View
      className="mt-5 overflow-hidden rounded-[20px] border border-line dark:border-line-dark"
      style={{ backgroundColor: palette.surface }}
    >
      <View className="flex-row">
        {cell(FEATURES[0])}
        <View className="my-3 w-px bg-line dark:bg-line-dark" />
        {cell(FEATURES[1])}
      </View>
      <View className="mx-3 h-px bg-line dark:bg-line-dark" />
      <View className="flex-row">
        {cell(FEATURES[2])}
        <View className="my-3 w-px bg-line dark:bg-line-dark" />
        {cell(FEATURES[3])}
      </View>
    </View>
  );
}

/** The saving against paying weekly for a year, from the store's prices. */
function yearlySaving(plans: PlanOption[]): number {
  const yearly = plans.find((p) => p.info.plan === "yearly")?.pkg.product;
  const weekly = plans.find((p) => p.info.plan === "weekly")?.pkg.product;
  if (!yearly || !weekly || weekly.price <= 0) return 0;
  const saving = Math.floor((1 - yearly.price / (weekly.price * WEEKS_PER_YEAR)) * 100) / 100;
  return saving >= 0.05 ? saving : 0;
}

/** Yearly / Weekly: which plan the card below shows. */
function PlanSwitch({
  plans,
  chosen,
  onPick,
}: {
  plans: PlanOption[];
  chosen: Plan | null;
  onPick: (plan: Plan) => void;
}) {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const saving = yearlySaving(plans);
  return (
    <View
      accessibilityRole="radiogroup"
      className="mt-6 flex-row self-center rounded-full border border-line bg-sheet p-1 dark:border-line-dark dark:bg-sheet-dark"
      style={{ width: "78%" }}
    >
      {plans.map(({ info }) => {
        const on = chosen === info.plan;
        const badge =
          info.plan === "yearly" && saving
            ? `-${new Intl.NumberFormat(locale, { style: "percent" }).format(saving)}`
            : null;
        return (
          <Pressable
            key={info.plan}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onPick(info.plan)}
            className={`h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-full ${
              on ? "bg-electric dark:bg-electric-dark" : ""
            }`}
          >
            <AppText
              weight="bold"
              className={`text-[15px] ${on ? "text-on-electric dark:text-on-electric-dark" : "text-ink dark:text-ink-dark"}`}
            >
              {t(`billing.plan.${info.plan}`)}
            </AppText>
            {badge ? (
              <View
                className={`rounded-full px-1.5 py-0.5 ${
                  on ? "bg-white/25" : "bg-select dark:bg-select-dark"
                }`}
              >
                <AppText
                  weight="bold"
                  className={`text-[11px] ${on ? "text-on-electric dark:text-on-electric-dark" : "text-electric dark:text-electric-dark"}`}
                >
                  {badge}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The shown plan, as one wide row: price, what it includes, its terms. */
function PlanCard({
  option,
  plans,
  current,
}: {
  option: PlanOption;
  plans: PlanOption[];
  current: boolean;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const format = useBillingFormat();
  const { info, pkg } = option;
  const product = pkg.product;
  const yearly = info.plan === "yearly";
  const saving = yearly ? yearlySaving(plans) : 0;

  const unit = yearly ? t("billing.paywall.unitYear") : t("billing.paywall.unitWeek");
  const allowance = t(`billing.paywall.allowance.${info.period}`, {
    amount: format.count(info.allowance),
  });
  const perWeek =
    yearly && product.pricePerWeekString
      ? t("billing.paywall.approxPerWeek", { price: product.pricePerWeekString })
      : null;
  // The saving itself is on the switch; the card just says why to pick it.
  const tag = current
    ? t("billing.paywall.currentPlan")
    : saving
      ? t("billing.paywall.bestValue")
      : // A fact, not "Cancel anytime": every plan can be cancelled (footer).
        t("billing.paywall.billedWeekly");

  return (
    <View
      accessible
      accessibilityLabel={[t(`billing.plan.${info.plan}`), `${product.priceString} ${unit}`, perWeek, allowance, tag]
        .filter(Boolean)
        .join(", ")}
      className="mt-4 flex-row items-center gap-3 self-stretch rounded-[22px] border-2 border-electric bg-sheet px-4 py-3.5 dark:border-electric-dark dark:bg-sheet-dark"
      style={{
        shadowColor: palette.electric,
        shadowOpacity: 0.16,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
      }}
    >
      <View className="h-11 w-11 items-center justify-center rounded-full bg-select dark:bg-select-dark">
        <SymbolView
          name={yearly ? { ios: "crown.fill", android: "workspace_premium" } : { ios: "calendar", android: "calendar_month" }}
          size={20}
          tintColor={palette.electric}
        />
      </View>
      <View className="flex-1">
        <View className="flex-row flex-wrap items-baseline gap-1">
          <AppText weight="extrabold" className="text-[22px] leading-[27px] text-ink dark:text-ink-dark">
            {product.priceString}
          </AppText>
          <AppText weight="medium" className="text-[14px] text-muted dark:text-muted-dark">
            {unit}
          </AppText>
        </View>
        {perWeek ? (
          <AppText className="text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {perWeek}
          </AppText>
        ) : null}
        {/* What the plan includes: always shown in full. */}
        <View className="mt-1 flex-row items-center gap-1">
          <SymbolView
            name={{ ios: "sparkles", android: "auto_awesome" }}
            size={12}
            tintColor={palette.electric}
          />
          <AppText
            weight="semibold"
            className="flex-1 text-[13px] leading-[17px] text-electric dark:text-electric-dark"
            style={{ textAlign: "left" }}
          >
            {allowance}
          </AppText>
        </View>
      </View>
      <View
        className={`rounded-full px-2.5 py-1 ${
          saving && !current ? "bg-electric dark:bg-electric-dark" : "bg-select dark:bg-select-dark"
        }`}
      >
        <View className="flex-row items-center gap-1">
          {saving && !current ? (
            <SymbolView name={{ ios: "star.fill", android: "star" }} size={10} tintColor={palette.onElectric} />
          ) : null}
          <AppText
            weight="bold"
            numberOfLines={1}
            className={`text-[12px] ${
              saving && !current ? "text-on-electric dark:text-on-electric-dark" : "text-electric dark:text-electric-dark"
            }`}
          >
            {tag}
          </AppText>
        </View>
      </View>
    </View>
  );
}

/** What a credit buys, feature by feature (the "How credits work" screen). */
function CreditsInfoButton() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("billing.explain.paywallButton")}
      hitSlop={8}
      onPress={() => router.push("/credits-info")}
      className="mt-2.5 flex-row items-center justify-center gap-1.5 self-center rounded-full px-3 py-1.5 active:bg-select dark:active:bg-select-dark"
    >
      <SymbolView name={{ ios: "info.circle", android: "info" }} size={15} tintColor={palette.electric} />
      <AppText weight="semibold" className="text-[14px] text-electric dark:text-electric-dark">
        {t("billing.explain.paywallButton")}
      </AppText>
    </Pressable>
  );
}

function ContinueButton({
  disabled,
  busy,
  onPress,
}: {
  disabled: boolean;
  busy: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("billing.paywall.continue")}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      className="mt-4 h-[58px] items-center justify-center rounded-full bg-electric active:opacity-85 dark:bg-electric-dark"
      style={[
        disabled ? { opacity: 0.4 } : null,
        {
          shadowColor: palette.electric,
          shadowOpacity: 0.3,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 5,
        },
      ]}
    >
      <Pulse active={busy} className="flex-row items-center gap-2.5">
        <AppText weight="bold" className="text-[19px] text-on-electric dark:text-on-electric-dark">
          {t("billing.paywall.continue")}
        </AppText>
        <ChevronForwardIcon size={16} color={palette.onElectric} rtl={rtl} />
      </Pulse>
    </Pressable>
  );
}

function Footer({
  busy,
  onRestore,
}: {
  busy: "buy" | "restore" | null;
  onRestore: () => void;
}) {
  const { t } = useTranslation();
  const format = useBillingFormat();
  const { language } = useLanguage();
  const legal = legalUrls(language);
  const dot = <AppText className="text-[12px] text-muted dark:text-muted-dark">·</AppText>;
  const link = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="link" hitSlop={6} onPress={onPress}>
      <AppText className="text-[12px] text-muted dark:text-muted-dark">{label}</AppText>
    </Pressable>
  );
  return (
    <View className="mt-3 items-center">
      <AppText className="px-2 text-center text-[12px] leading-[17px] text-muted dark:text-muted-dark">
        {t("billing.paywall.disclosure", { store: format.store })}
      </AppText>
      <View className="mt-3 flex-row flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: busy === "restore", disabled: busy !== null }}
          disabled={busy !== null}
          onPress={onRestore}
          hitSlop={6}
        >
          <Pulse active={busy === "restore"}>
            <AppText weight="semibold" className="text-[12px] text-electric dark:text-electric-dark">
              {t("billing.paywall.restore")}
            </AppText>
          </Pulse>
        </Pressable>
        {dot}
        <Pressable accessibilityRole="link" hitSlop={6} onPress={() => router.push("/credits")}>
          <AppText weight="semibold" className="text-[12px] text-electric dark:text-electric-dark">
            {t("billing.buyCredits")}
          </AppText>
        </Pressable>
        {legal.terms ? dot : null}
        {legal.terms ? link(t("billing.paywall.terms"), () => void Linking.openURL(legal.terms!)) : null}
        {legal.privacy ? dot : null}
        {legal.privacy ? link(t("billing.paywall.privacy"), () => void Linking.openURL(legal.privacy!)) : null}
      </View>
    </View>
  );
}

/** The plans' shape while they load: switch, one card, button. */
function PlansSkeleton() {
  return (
    <SkeletonScreen>
      <View className="mt-6 items-center">
        <Skeleton width="78%" height={52} radius={26} />
      </View>
      <View className="mt-4">
        <Skeleton height={76} radius={22} />
      </View>
      <View className="mt-6">
        <Skeleton height={58} radius={29} />
      </View>
    </SkeletonScreen>
  );
}
