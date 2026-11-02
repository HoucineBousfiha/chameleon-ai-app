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
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
import { StatusPanel } from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { useGetToken } from "@/lib/auth/use-get-token";
import { refreshBilling, syncBilling } from "@/lib/billing/api";
import { prepareLocalPrice } from "@/lib/billing/local-price";
import { baseProductId, type BillingStatus, type Plan } from "@/lib/billing/model";
import {
  buyPackage,
  getOffering,
  purchasesAvailable,
  readyFor,
  restore,
} from "@/lib/billing/purchases";
import { haptic } from "@/lib/haptics";
import { showToast } from "@/lib/toast";

type State =
  | { kind: "loading" }
  | { kind: "ready"; plans: PlanOption[]; status: BillingStatus | null }
  | { kind: "unavailable" }
  | { kind: "not-in-build" };

const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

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
    await prepareLocalPrice(plans[0]?.pkg.product.currencyCode);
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

      <CloseButton top={insets.top} onPress={close} />
    </View>
  );
}
