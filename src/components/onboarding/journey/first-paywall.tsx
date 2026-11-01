import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import {
  CloseButton,
  ContinueButton,
  CreditsInfoButton,
  FeatureGrid,
  Footer,
  Hero,
  PlanCard,
  PlansSkeleton,
  PlanSwitch,
  type PlanOption,
} from "@/components/billing/paywall-parts";
import { QuietButton } from "@/components/onboarding/journey/kit";
import { StatusPanel } from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { useGetToken } from "@/lib/auth/use-get-token";
import { fetchBillingCatalog, refreshBilling, syncBilling } from "@/lib/billing/api";
import {
  baseProductId,
  type BillingStatus,
  type Plan,
} from "@/lib/billing/model";
import {
  buyPackage,
  getOffering,
  purchasesAvailable,
  readyFor,
  readyToBrowse,
  restore,
} from "@/lib/billing/purchases";
import { trackOnboardingCompleted } from "@/lib/events/onboarding";
import { haptic } from "@/lib/haptics";
import { finishOnboarding } from "@/lib/launch/launch-flow";
import { showToast } from "@/lib/toast";
import { usePalette } from "@/theme/use-palette";

// The journey's last screen, once, on first launch. The paywall's own layout and
// pieces (src/app/paywall.tsx), plus the free report. Same plans, prices and rules
// (docs/monetization.md): prices come from the store, what a plan
// includes from the server, and buying needs an account, so that's asked for
// only when someone actually buys. Leaving is as easy as paying: the free report
// is a real offer, and it's one tap away.

type State =
  | { kind: "loading" }
  | { kind: "ready"; plans: PlanOption[]; status: BillingStatus | null }
  | { kind: "unavailable" }
  | { kind: "not-in-build" };

function finish() {
  trackOnboardingCompleted();
  finishOnboarding();
}

/** Today, then later: what happens when, with no surprise in it. */
function FreeFirst({ free }: { free: boolean }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  if (!free) return null;
  return (
    <View className="mt-4 flex-row items-start gap-3 rounded-[18px] bg-success-soft p-3.5 dark:bg-success-soft-dark">
      <SymbolView name={{ ios: "gift.fill", android: "redeem" }} size={24} tintColor={palette.success} />
      <View className="flex-1">
        <AppText weight="bold" className="text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
          {t("onboarding.journey.paywall.freeTitle")}
        </AppText>
        <AppText className="mt-0.5 text-[13px] leading-[18px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {t("onboarding.journey.paywall.freeBody")}
        </AppText>
      </View>
    </View>
  );
}

export function FirstPaywall() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const getToken = useGetToken();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [picked, setPicked] = useState<Plan | null>(null);
  const [busy, setBusy] = useState<"buy" | "restore" | null>(null);
  // What the person wanted when sent to sign in: done once they're back.
  const pending = useRef<"buy" | "restore" | null>(null);

  const load = useCallback(async (): Promise<State> => {
    if (!purchasesAvailable()) return { kind: "not-in-build" };
    const status = userId ? await refreshBilling(getToken) : null;
    const catalog = status ?? (await fetchBillingCatalog());
    if (!catalog) return { kind: "unavailable" };
    const ready = userId ? await readyFor(userId) : readyToBrowse();
    if (!ready) return { kind: "unavailable" };
    const offering = await getOffering(catalog.offerings.subscriptions);
    if (!offering) return { kind: "unavailable" };
    const plans = catalog.plans
      .map((info) => ({
        info,
        pkg: offering.availablePackages.find((p) =>
          info.productIds.includes(baseProductId(p.product.identifier)),
        ),
      }))
      .filter((p): p is PlanOption => !!p.pkg)
      // Yearly first.
      .sort((a, b) => (a.info.plan === "yearly" ? -1 : b.info.plan === "yearly" ? 1 : 0));
    if (plans.length === 0) return { kind: "unavailable" };
    return { kind: "ready", plans, status };
  }, [getToken, userId]);

  const plans = state.kind === "ready" ? state.plans : [];
  const shown = plans.find((p) => p.info.plan === picked) ?? plans[0] ?? null;
  const status = state.kind === "ready" ? state.status : null;
  // Before there's an account: the offer for anyone new. With one, the server knows.
  const free = status ? status.trial === "available" : true;

  const confirm = useCallback(
    async (message: string) => {
      const synced = await syncBilling(getToken);
      if (synced?.subscription?.active) {
        haptic.saved();
        showToast(message);
        finish();
      } else {
        showToast(t("billing.toast.late"), "info");
      }
    },
    [getToken, t],
  );

  const buy = useCallback(
    async (option: PlanOption) => {
      setBusy("buy");
      const outcome = await buyPackage(option.pkg);
      if (outcome === "purchased") await confirm(t("billing.toast.subscribed"));
      else if (outcome === "pending") showToast(t("billing.toast.pending"), "info");
      else if (outcome === "failed") {
        haptic.failed();
        showToast(t("billing.toast.failed"), "error");
      }
      setBusy(null);
    },
    [confirm, t],
  );

  const restoreNow = useCallback(
    async (account: string) => {
      setBusy("restore");
      const restored = (await readyFor(account)) && (await restore());
      if (restored) await confirm(t("billing.toast.restored"));
      else showToast(t("billing.toast.restoreFailed"), "error");
      setBusy(null);
    },
    [confirm, t],
  );

  // Loads prices, and again after signing in: then the status is the account's,
  // and whatever the person was doing carries on.
  useEffect(() => {
    if (!isLoaded) return;
    let alive = true;
    void load().then((next) => {
      if (!alive) return;
      setState(next);
      if (!userId || next.kind !== "ready") return;
      // Already subscribed on this account (a reinstall): nothing to sell.
      if (next.status?.subscription?.active) {
        pending.current = null;
        finish();
        return;
      }
      const wanted = pending.current;
      pending.current = null;
      if (wanted === "restore") void restoreNow(userId);
      else if (wanted === "buy") {
        const option = next.plans.find((p) => p.info.plan === picked) ?? next.plans[0];
        void buy(option);
      }
    });
    return () => {
      alive = false;
    };
    // The account decides; `picked` is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn, load]);

  const onContinue = () => {
    if (!shown) return;
    if (!userId) {
      pending.current = "buy";
      router.push("/sign-in");
      return;
    }
    void buy(shown);
  };

  const onRestore = () => {
    if (!userId) {
      pending.current = "restore";
      router.push("/sign-in");
      return;
    }
    void restoreNow(userId);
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
          <FreeFirst free={free} />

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
                state.kind === "unavailable"
                  ? {
                      label: t("billing.retry"),
                      onPress: () => {
                        setState({ kind: "loading" });
                        void load().then(setState);
                      },
                    }
                  : undefined
              }
            />
          ) : (
            <>
              {plans.length > 1 ? (
                <PlanSwitch
                  plans={plans}
                  chosen={shown?.info.plan ?? null}
                  onPick={(plan) => {
                    haptic.tick();
                    setPicked(plan);
                  }}
                />
              ) : null}
              {shown ? <PlanCard option={shown} plans={plans} current={false} /> : null}
              {/* Its numbers are the account's: offered once there is one. */}
              {userId ? <CreditsInfoButton /> : null}
              <ContinueButton disabled={busy === "restore"} busy={busy === "buy"} onPress={onContinue} />
              {userId ? null : (
                <AppText className="mt-1.5 text-center text-[12.5px] text-muted dark:text-muted-dark">
                  {t("onboarding.journey.paywall.accountNote")}
                </AppText>
              )}
            </>
          )}

          {/* The free report is a real offer, one tap away. Without one, the X closes. */}
          {free ? (
            <QuietButton label={t("onboarding.journey.paywall.startFree")} tone="electric" onPress={finish} />
          ) : null}

          <Footer busy={busy} onRestore={onRestore} showCredits={false} />
        </View>
      </ScrollView>

      <CloseButton top={insets.top} onPress={finish} />
    </View>
  );
}
