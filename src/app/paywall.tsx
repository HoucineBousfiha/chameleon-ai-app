// The subscription paywall (PLAN.md Phase 11), built with the app's own
// design system: organic background, brand lockup, cards on the canvas,
// Electric Blue (design/auth-screen-ui.png is the closest reference). It
// follows the app's Light / Dark / System setting and its four languages
// with RTL. Plans and prices come live from RevenueCat's "default"
// offering (the store's price, in the person's currency); which plan gives
// how many credits comes from the server. Opened when a paid analysis needs
// a plan, or from Plan & credits; never on launch, never in the way of
// recording. Buying goes through the store's own sheet; afterwards the
// server re-reads RevenueCat: access and credits come from there, never
// from this screen.
import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, ScrollView, View } from "react-native";
import type { PurchasesPackage } from "react-native-purchases";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand/brand-lockup";
import { StatusPanel } from "@/components/report/report-parts";
import { OrganicBackground } from "@/components/splash/organic-background";
import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Pulse, Skeleton, SkeletonScreen, SkeletonText } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { useGetToken } from "@/lib/auth/use-get-token";
import { refreshBilling, syncBilling } from "@/lib/billing/api";
import { useBillingFormat } from "@/lib/billing/format";
import { baseProductId, type BillingStatus, type PlanInfo } from "@/lib/billing/model";
import {
  buyPackage,
  getOffering,
  purchasesAvailable,
  readyFor,
  restore,
} from "@/lib/billing/purchases";
import { haptic } from "@/lib/haptics";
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

const FEATURES: {
  key: "evidence" | "analysis" | "nextSteps" | "packs";
  icon: SymbolViewProps["name"];
}[] = [
  { key: "evidence", icon: { ios: "lock.shield.fill", android: "shield_lock" } },
  { key: "analysis", icon: { ios: "sparkles", android: "auto_awesome" } },
  { key: "nextSteps", icon: { ios: "signpost.right.fill", android: "signpost" } },
  { key: "packs", icon: { ios: "plus.circle.fill", android: "add_circle" } },
];

export default function PaywallScreen() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const getToken = useGetToken();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [selected, setSelected] = useState<string | null>(null);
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

  const current =
    state.kind === "ready" && state.status?.subscription?.active
      ? state.status.subscription.plan
      : null;
  // Preselected: yearly, unless it's the plan the person already has.
  const choice =
    state.kind === "ready"
      ? (state.plans.find((p) => p.pkg.identifier === selected && p.info.plan !== current) ??
        state.plans.find((p) => p.info.plan !== current) ??
        null)
      : null;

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
      <OrganicBackground flow="home" />

      <View style={{ paddingTop: insets.top + 6 }} className="flex-row justify-end px-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("billing.close")}
          hitSlop={8}
          onPress={close}
          className="h-10 w-10 items-center justify-center rounded-full border border-line bg-sheet active:opacity-80 dark:border-line-dark dark:bg-sheet-dark"
        >
          <SymbolView name={{ ios: "xmark", android: "close" }} size={15} tintColor={palette.ink} />
        </Pressable>
      </View>

      {state.kind === "loading" ? (
        <PaywallSkeleton />
      ) : state.kind !== "ready" ? (
        <View className="px-5">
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
        </View>
      ) : (
        <>
          <ScrollView
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}
          >
            <Hero />

            <View className="mt-7 gap-3">
              {state.plans.map((option) => (
                <PlanCard
                  key={option.pkg.identifier}
                  option={option}
                  plans={state.plans}
                  selected={choice?.pkg.identifier === option.pkg.identifier}
                  current={option.info.plan === current}
                  onSelect={() => {
                    haptic.tick();
                    setSelected(option.pkg.identifier);
                  }}
                />
              ))}
            </View>

            <BuyPackLink />
          </ScrollView>

          <Footer
            busy={busy}
            canBuy={!!choice}
            onBuy={() => void buy()}
            onRestore={() => void restorePurchases()}
            bottom={insets.bottom}
          />
        </>
      )}
    </View>
  );
}

function Hero() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <>
      <View className="items-center">
        <BrandLockup variant="stacked" />
      </View>
      <AppText
        weight="extrabold"
        accessibilityRole="header"
        className="mt-6 text-center text-[28px] leading-[34px] text-ink dark:text-ink-dark"
        style={{ letterSpacing: -0.5 }}
      >
        {t("billing.paywall.title")}
      </AppText>
      <AppText className="mt-2.5 text-center text-[15px] leading-[22px] text-muted dark:text-muted-dark">
        {t("billing.paywall.subtitle")}
      </AppText>

      <View className="mt-6 gap-3 rounded-[20px] border border-line bg-sheet px-4 py-4 dark:border-line-dark dark:bg-sheet-dark">
        {FEATURES.map((f) => (
          <View key={f.key} className="flex-row items-center gap-3">
            <View className="h-9 w-9 items-center justify-center rounded-full bg-select dark:bg-select-dark">
              <SymbolView name={f.icon} size={17} tintColor={palette.electric} />
            </View>
            <AppText
              weight="medium"
              className="flex-1 text-[15px] leading-[20px] text-ink dark:text-ink-dark"
              style={{ textAlign: "left" }}
            >
              {t(`billing.paywall.features.${f.key}`)}
            </AppText>
          </View>
        ))}
      </View>
    </>
  );
}

function PlanCard({
  option,
  plans,
  selected,
  current,
  onSelect,
}: {
  option: PlanOption;
  plans: PlanOption[];
  selected: boolean;
  current: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const format = useBillingFormat();
  const { info, pkg } = option;
  const product = pkg.product;
  const yearly = info.plan === "yearly";

  // "Best value" only when the store's own prices say so.
  const weekly = plans.find((p) => p.info.plan === "weekly")?.pkg.product;
  const bestValue =
    yearly && !!weekly && product.pricePerWeek !== null && product.pricePerWeek < weekly.price;

  const name = t(`billing.plan.${info.plan}`);
  const price = yearly
    ? t("billing.paywall.perYear", { price: product.priceString })
    : t("billing.paywall.perWeek", { price: product.priceString });
  const allowance = t(`billing.allowance.${info.period}`, {
    amount: format.count(info.allowance),
  });
  const perWeek =
    yearly && product.pricePerWeekString
      ? t("billing.paywall.yearlyPerWeek", { price: product.pricePerWeekString })
      : null;

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: current }}
      accessibilityLabel={[
        name,
        price,
        allowance,
        perWeek,
        current ? t("billing.paywall.currentPlan") : null,
      ]
        .filter(Boolean)
        .join(", ")}
      disabled={current}
      onPress={onSelect}
      className={`rounded-[20px] border-2 bg-sheet px-4 py-4 dark:bg-sheet-dark ${
        selected
          ? "border-electric dark:border-electric-dark"
          : "border-line dark:border-line-dark"
      }`}
      style={current ? { opacity: 0.6 } : undefined}
    >
      {bestValue || current ? (
        <View className="absolute -top-3 end-4 rounded-full bg-electric px-2.5 py-1 dark:bg-electric-dark">
          <AppText weight="bold" className="text-[11px] text-on-electric dark:text-on-electric-dark">
            {current ? t("billing.paywall.currentPlan") : t("billing.paywall.bestValue")}
          </AppText>
        </View>
      ) : null}
      <View className="flex-row items-center gap-3">
        <View
          className={`h-6 w-6 items-center justify-center rounded-full border-2 ${
            selected
              ? "border-electric dark:border-electric-dark"
              : "border-control dark:border-control-dark"
          }`}
        >
          {selected ? (
            <View className="h-3 w-3 rounded-full bg-electric dark:bg-electric-dark" />
          ) : null}
        </View>
        <View className="flex-1">
          <View className="flex-row items-baseline justify-between gap-2">
            <AppText weight="bold" className="text-[17px] text-ink dark:text-ink-dark">
              {name}
            </AppText>
            <AppText weight="bold" className="text-[16px] text-ink dark:text-ink-dark">
              {price}
            </AppText>
          </View>
          <View className="mt-1 flex-row items-center gap-1.5">
            <SymbolView
              name={{ ios: "sparkles", android: "auto_awesome" }}
              size={12}
              tintColor={palette.electric}
            />
            <AppText
              className="flex-1 text-[13px] text-muted dark:text-muted-dark"
              style={{ textAlign: "left" }}
            >
              {allowance}
            </AppText>
          </View>
          {perWeek ? (
            <AppText
              className="mt-0.5 text-[13px] text-muted dark:text-muted-dark"
              style={{ textAlign: "left" }}
            >
              {perWeek}
            </AppText>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** One-time packs, for people who don't want a subscription. */
function BuyPackLink() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push("/credits")}
      className="mt-4 flex-row items-center justify-center gap-1.5 py-2 active:opacity-70"
    >
      <AppText weight="semibold" className="text-[14px] text-electric dark:text-electric-dark">
        {t("billing.paywall.buyPack")}
      </AppText>
      <ChevronForwardIcon size={12} color={palette.electric} rtl={rtl} />
    </Pressable>
  );
}

function Footer({
  busy,
  canBuy,
  onBuy,
  onRestore,
  bottom,
}: {
  busy: "buy" | "restore" | null;
  canBuy: boolean;
  onBuy: () => void;
  onRestore: () => void;
  bottom: number;
}) {
  const { t } = useTranslation();
  const format = useBillingFormat();
  const legal = legalUrls();
  const link = (label: string, onPress: () => void, running?: boolean) => (
    <Pressable
      accessibilityRole={running === undefined ? "link" : "button"}
      accessibilityState={
        running === undefined ? undefined : { busy: running, disabled: busy !== null }
      }
      disabled={busy !== null}
      onPress={onPress}
      hitSlop={6}
    >
      <Pulse active={!!running}>
        <AppText weight="semibold" className="text-[12px] text-muted dark:text-muted-dark">
          {label}
        </AppText>
      </Pulse>
    </Pressable>
  );
  const dot = <AppText className="text-[12px] text-muted dark:text-muted-dark">·</AppText>;
  return (
    <View
      className="border-t border-line bg-canvas px-5 pt-3 dark:border-line-dark dark:bg-canvas-dark"
      style={{ paddingBottom: Math.max(bottom, 12) }}
    >
      <PrimaryButton
        label={t("billing.paywall.continue")}
        onPress={onBuy}
        disabled={!canBuy || busy === "restore"}
        busy={busy === "buy"}
      />
      <AppText className="mt-2.5 text-center text-[11px] leading-[15px] text-muted dark:text-muted-dark">
        {t("billing.paywall.disclosure", { store: format.store })}
      </AppText>
      <View className="mt-2 flex-row items-center justify-center gap-3">
        {link(t("billing.paywall.restore"), onRestore, busy === "restore")}
        {legal.terms ? dot : null}
        {legal.terms ? link(t("billing.paywall.terms"), () => void Linking.openURL(legal.terms!)) : null}
        {legal.privacy ? dot : null}
        {legal.privacy
          ? link(t("billing.paywall.privacy"), () => void Linking.openURL(legal.privacy!))
          : null}
      </View>
    </View>
  );
}

/** The paywall's shape while plans load: lockup, title, features, two plans, button. */
function PaywallSkeleton() {
  return (
    <SkeletonScreen>
      <View className="px-5">
        <View className="items-center">
          <Skeleton width={64} height={64} radius={32} />
          <View className="mt-2">
            <Skeleton width={172} height={30} radius={8} />
          </View>
        </View>
        <View className="mt-6 items-center gap-2">
          <Skeleton width="80%" height={28} radius={10} />
          <Skeleton width="60%" height={28} radius={10} />
        </View>
        <View className="mt-3">
          <SkeletonText lines={2} lineHeight={15} lastWidth="70%" />
        </View>
        <View className="mt-6">
          <Skeleton height={176} radius={20} />
        </View>
        <View className="mt-7 gap-3">
          <Skeleton height={92} radius={20} />
          <Skeleton height={72} radius={20} />
        </View>
        <View className="mt-6">
          <Skeleton height={50} radius={25} />
        </View>
      </View>
    </SkeletonScreen>
  );
}
