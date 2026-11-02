// AI credits: shown when the person is out of credits (`reason=out`), or to
// buy a pack from Plan & credits. Never blocks anything: recording, saved
// evidence, reports and emergency numbers work without credits. Two honest
// options when out: wait for the next allowance (with its date), or buy a
// one-time pack (prices from the store). Credits are granted by the server
// once RevenueCat confirms the purchase, never by this screen.
import { useAuth } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import type { PurchasesPackage } from "react-native-purchases";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StatusPanel } from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Pulse, Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useGetToken } from "@/lib/auth/use-get-token";
import { syncBilling, useBilling } from "@/lib/billing/api";
import { useBillingFormat } from "@/lib/billing/format";
import { prepareLocalPrice } from "@/lib/billing/local-price";
import { baseProductId, type BillingStatus } from "@/lib/billing/model";
import {
  buyPackage,
  getOffering,
  purchasesAvailable,
  readyFor,
} from "@/lib/billing/purchases";
import { showToast } from "@/lib/toast";
import { usePalette } from "@/theme/use-palette";

type Pack = { pkg: PurchasesPackage; credits: number };
type PacksState = { kind: "loading" } | { kind: "ready"; packs: Pack[] } | { kind: "unavailable" };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function CreditsScreen() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const getToken = useGetToken();
  const format = useBillingFormat();
  const { state, refresh } = useBilling(getToken, !!isSignedIn);
  const [packs, setPacks] = useState<PacksState>({ kind: "loading" });
  const [buying, setBuying] = useState<string | null>(null);
  const status = state.kind === "loaded" ? state.status : null;

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.replace("/sign-in");
  }, [isLoaded, isSignedIn]);

  const fetchPacks = useCallback(async (s: BillingStatus): Promise<PacksState> => {
    if (!userId || !purchasesAvailable() || !(await readyFor(userId))) {
      return { kind: "unavailable" };
    }
    const offering = await getOffering(s.offerings.credits);
    if (!offering) return { kind: "unavailable" };
    // Only packs the server knows (it decides how many credits each gives).
    const list = s.packs
      .map((p) => ({
        credits: p.credits,
        pkg: offering.availablePackages.find(
          (pkg) => baseProductId(pkg.product.identifier) === p.productId,
        ),
      }))
      .filter((p): p is Pack => !!p.pkg)
      .sort((a, b) => a.credits - b.credits);
    await prepareLocalPrice(list[0]?.pkg.product.currencyCode);
    return list.length ? { kind: "ready", packs: list } : { kind: "unavailable" };
  }, [userId]);
  const loadPacks = useCallback(
    (s: BillingStatus) => void fetchPacks(s).then(setPacks),
    [fetchPacks],
  );

  // Once the status is here (it says which packs exist).
  const loadingPacks = packs.kind === "loading";
  useEffect(() => {
    if (status && loadingPacks) void fetchPacks(status).then(setPacks);
  }, [fetchPacks, loadingPacks, status]);

  const buy = async (pack: Pack) => {
    if (!status) return;
    const before = status.credits.topUp;
    setBuying(pack.pkg.identifier);
    const outcome = await buyPackage(pack.pkg);
    if (outcome === "purchased") {
      // The server grants it when RevenueCat confirms: usually seconds.
      let added = false;
      for (let i = 0; i < 5 && !added; i++) {
        if (i > 0) await wait(2000);
        const next = await syncBilling(getToken);
        added = !!next && next.credits.topUp > before;
      }
      showToast(added ? t("billing.toast.creditsAdded") : t("billing.toast.late"), added ? "success" : "info");
      if (added && reason === "out") router.back();
    } else if (outcome === "pending") {
      showToast(t("billing.toast.pending"), "info");
    } else if (outcome === "failed") {
      showToast(t("billing.toast.failed"), "error");
    }
    setBuying(null);
  };

  const out = reason === "out";
  const subscribed = !!status?.subscription?.active;

  let content;
  if (state.kind === "loading" || state.kind === "signed-out") {
    content = <CreditsSkeleton />;
  } else if (state.kind === "unavailable" || !status) {
    content = (
      <StatusPanel
        icon={{ ios: "wifi.exclamationmark", android: "wifi_off" }}
        title={t("billing.unavailableTitle")}
        body={t("billing.unavailableBody")}
        action={{ label: t("billing.retry"), onPress: () => void refresh() }}
      />
    );
  } else {
    content = (
      <>
        {out ? (
          <AppText
            className="mt-2 text-[15px] leading-[21px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {t("billing.credits.introOut")}
          </AppText>
        ) : null}
        <AppText
          weight="semibold"
          className="mt-4 text-[15px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left" }}
        >
          {t("billing.credits.availableNow", { count: format.count(status.credits.available) })}
        </AppText>

        {/* Option 1: wait for the next allowance (or say none will come). */}
        <View className="mt-5 rounded-[18px] border border-line bg-sheet p-4 dark:border-line-dark dark:bg-sheet-dark">
          <View className="flex-row items-center gap-3">
            <SymbolView name={{ ios: "calendar", android: "event" }} size={20} tintColor={palette.electric} />
            <AppText weight="semibold" className="flex-1 text-[16px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
              {subscribed ? t("billing.credits.waitTitle") : t("billing.plan.none")}
            </AppText>
          </View>
          <AppText className="mt-2 text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {!subscribed
              ? t("billing.credits.noPlan")
              : status.nextResetAt && status.allowance
                ? t("billing.credits.waitBody", {
                    amount: format.count(status.allowance.amount),
                    date: format.date(status.nextResetAt),
                  })
                : t("billing.credits.noReset")}
          </AppText>
          {!subscribed || !status.nextResetAt ? (
            <View className="mt-4">
              <PrimaryButton label={t("billing.seePlans")} onPress={() => router.push("/paywall")} />
            </View>
          ) : null}
        </View>

        {/* Option 2: a one-time pack. */}
        <AppText
          weight="semibold"
          accessibilityRole="header"
          className="mb-2 mt-7 px-1 text-[13px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t("billing.credits.packsTitle")}
        </AppText>
        {packs.kind === "loading" ? (
          <PacksSkeleton />
        ) : packs.kind === "unavailable" ? (
          <StatusPanel
            icon={{ ios: "bag", android: "shopping_bag" }}
            title={t("billing.credits.packsUnavailable")}
            action={{
              label: t("billing.retry"),
              onPress: () => {
                setPacks({ kind: "loading" });
                loadPacks(status);
              },
            }}
          />
        ) : (
          <View className="overflow-hidden rounded-[18px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
            {packs.packs.map((pack, i) => {
              const busy = buying === pack.pkg.identifier;
              const localPrice = format.localPrice(pack.pkg.product);
              return (
                <View key={pack.pkg.identifier}>
                  {i > 0 ? <View className="ms-4 h-px bg-line dark:bg-line-dark" /> : null}
                  <View className="min-h-[68px] flex-row items-center gap-3 px-4 py-3">
                    <View className="flex-1">
                      <AppText weight="semibold" className="text-[16px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                        {t("billing.credits.pack", { count: format.count(pack.credits) })}
                      </AppText>
                      <AppText className="mt-0.5 text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                        {t("billing.credits.packDetail")}
                      </AppText>
                      {localPrice ? (
                        <AppText className="text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                          {localPrice}
                        </AppText>
                      ) : null}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={[t("billing.credits.pack", { count: format.count(pack.credits) }), pack.pkg.product.priceString, localPrice]
                        .filter(Boolean)
                        .join(", ")}
                      accessibilityState={{ busy, disabled: buying !== null }}
                      disabled={buying !== null}
                      onPress={() => void buy(pack)}
                      className="h-10 min-w-[92px] items-center justify-center rounded-full bg-electric px-4 active:opacity-80 dark:bg-electric-dark"
                      style={buying !== null && !busy ? { opacity: 0.5 } : undefined}
                    >
                      <Pulse active={busy}>
                        <AppText weight="semibold" className="text-[15px] text-on-electric dark:text-on-electric-dark">
                          {pack.pkg.product.priceString}
                        </AppText>
                      </Pulse>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}
        <AppText
          className="mt-3 px-1 text-[13px] leading-[18px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t("billing.credits.note")}
        </AppText>
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => router.push("/credits-info")}
          className="mt-3 flex-row items-center gap-1.5 self-start px-1 active:opacity-60"
        >
          <SymbolView name={{ ios: "info.circle", android: "info" }} size={14} tintColor={palette.electric} />
          <AppText weight="semibold" className="text-[14px] text-electric dark:text-electric-dark">
            {t("billing.explain.open")}
          </AppText>
        </Pressable>
      </>
    );
  }

  return (
    <View className="flex-1 bg-sheet dark:bg-sheet-dark">
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 24,
          paddingBottom: Math.max(insets.bottom, 16) + 16,
        }}
      >
        <View className="flex-row items-start gap-3">
          <AppText
            weight="extrabold"
            accessibilityRole="header"
            className="flex-1 text-[26px] leading-[32px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left", letterSpacing: -0.4 }}
          >
            {out ? t("billing.credits.titleOut") : t("billing.credits.titleBuy")}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("billing.close")}
            hitSlop={8}
            onPress={() => router.back()}
            className="h-9 w-9 items-center justify-center rounded-full bg-select active:opacity-80 dark:bg-select-dark"
          >
            <SymbolView name={{ ios: "xmark", android: "close" }} size={14} tintColor={palette.ink} />
          </Pressable>
        </View>
        {content}
      </ScrollView>
    </View>
  );
}

function PacksSkeleton() {
  return (
    <SkeletonScreen>
      <View className="overflow-hidden rounded-[18px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
        {[0, 1, 2].map((i) => (
          <View key={i} className="min-h-[68px] flex-row items-center gap-3 px-4 py-3">
            <View className="flex-1 gap-2">
              <Skeleton height={16} width="45%" />
              <Skeleton height={12} width="65%" />
            </View>
            <Skeleton height={40} width={92} radius={20} />
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}

function CreditsSkeleton() {
  return (
    <SkeletonScreen>
      <View className="mt-4 gap-2">
        <Skeleton height={14} />
        <Skeleton height={14} width="70%" />
      </View>
      <View className="mt-5">
        <Skeleton height={104} radius={18} />
      </View>
      <View className="mb-2 mt-7">
        <Skeleton height={12} width={120} />
      </View>
      <PacksSkeleton />
    </SkeletonScreen>
  );
}
