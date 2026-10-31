import { useAuth } from "@clerk/expo";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { StatusPanel } from "@/components/report/report-parts";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { AppText } from "@/components/ui/app-text";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useGetToken } from "@/lib/auth/use-get-token";
import { syncBilling, useBilling } from "@/lib/billing/api";
import { useBillingFormat } from "@/lib/billing/format";
import type { BillingStatus, LedgerItem } from "@/lib/billing/model";
import { openStoreSubscriptions, readyFor, restore } from "@/lib/billing/purchases";
import { showToast } from "@/lib/toast";

/**
 * Settings → Plan & credits: what the server's ledger says (credits by
 * kind, plan and renewal, next credits, the free analysis, recent use),
 * and the ways to change it: plans (paywall), packs, the store's own
 * subscription page (cancelling happens there), restore purchases.
 */
export default function PlanScreen() {
  const { t } = useTranslation();
  const { isSignedIn, userId } = useAuth();
  const getToken = useGetToken();
  const { state, refresh } = useBilling(getToken, !!isSignedIn);
  const [restoring, setRestoring] = useState(false);
  const format = useBillingFormat();

  // Back from the paywall or the store's page: read it again.
  useFocusEffect(
    useCallback(() => {
      if (isSignedIn) void refresh();
    }, [isSignedIn, refresh]),
  );

  const restorePurchases = async () => {
    if (!userId) return;
    setRestoring(true);
    const restored = (await readyFor(userId)) && (await restore());
    const status = restored ? await syncBilling(getToken) : null;
    setRestoring(false);
    showToast(
      status ? t("billing.toast.restored") : t("billing.toast.restoreFailed"),
      status ? "success" : "error",
    );
  };

  const manage = async (status: BillingStatus) => {
    const opened =
      !!userId &&
      (await readyFor(userId)) &&
      (await openStoreSubscriptions(status.subscription?.managementUrl ?? null));
    if (!opened) showToast(t("billing.toast.manageFailed", { store: format.store }), "error");
  };

  let content;
  if (state.kind === "signed-out") {
    content = (
      <StatusPanel
        icon={{ ios: "person.crop.circle", android: "account_circle" }}
        title={t("billing.signedOutTitle")}
        body={t("billing.signedOutBody")}
        action={{ label: t("billing.signIn"), onPress: () => router.push("/sign-in") }}
      />
    );
  } else if (state.kind === "loading") {
    content = <PlanSkeleton />;
  } else if (state.kind === "unavailable") {
    content = (
      <StatusPanel
        icon={{ ios: "wifi.exclamationmark", android: "wifi_off" }}
        title={t("billing.unavailableTitle")}
        body={t("billing.unavailableBody")}
        action={{ label: t("billing.retry"), onPress: () => void refresh() }}
      />
    );
  } else {
    const { status } = state;
    const sub = status.subscription;
    const active = !!sub?.active;
    const planValue = !sub
      ? undefined
      : !active
        ? t("billing.status.ended")
        : sub.billingIssue && sub.graceExpiresAt
          ? t("billing.status.billingIssue", { date: format.date(sub.graceExpiresAt) })
          : sub.expiresAt
            ? sub.willRenew
              ? t("billing.status.renews", { date: format.date(sub.expiresAt) })
              : t("billing.status.ends", { date: format.date(sub.expiresAt) })
            : undefined;

    content = (
      <>
        <BalanceCard status={status} />

        <SettingsSection
          title={t("billing.planSection")}
          footer={
            active && status.allowance
              ? t(`billing.allowance.${status.allowance.period}`, {
                  amount: format.count(status.allowance.amount),
                })
              : undefined
          }
        >
          <SettingsRow
            icon={{ ios: "crown.fill", android: "workspace_premium" }}
            label={sub ? t(`billing.plan.${sub.plan}`) : t("billing.plan.none")}
            value={planValue}
          />
          {active && status.nextResetAt && status.allowance ? (
            <SettingsRow
              icon={{ ios: "calendar", android: "event" }}
              label={t("billing.nextCredits")}
              value={t("billing.nextCreditsValue", {
                amount: format.count(status.allowance.amount),
                date: format.date(status.nextResetAt),
              })}
            />
          ) : null}
          <SettingsRow
            icon={{ ios: "gift.fill", android: "redeem" }}
            label={t("billing.trial.label")}
            value={t(`billing.trial.${status.trial}`)}
          />
        </SettingsSection>

        <SettingsSection title={t("billing.actions")}>
          <SettingsRow
            icon={{ ios: "sparkles", android: "auto_awesome" }}
            label={active ? t("billing.changePlan") : t("billing.seePlans")}
            onPress={() => router.push("/paywall")}
          />
          <SettingsRow
            icon={{ ios: "plus.circle.fill", android: "add_circle" }}
            label={t("billing.buyCredits")}
            onPress={() => router.push("/credits")}
          />
          {sub ? (
            <SettingsRow
              icon={{ ios: "gearshape.fill", android: "settings" }}
              label={t("billing.manage")}
              onPress={() => void manage(status)}
            />
          ) : null}
          <SettingsRow
            icon={{ ios: "arrow.clockwise", android: "restore" }}
            label={t("billing.restore")}
            onPress={() => void restorePurchases()}
            busy={restoring}
          />
        </SettingsSection>

        {status.recent.length > 0 ? (
          <SettingsSection title={t("billing.activity")}>
            {status.recent.map((item, i) => (
              <ActivityRow key={`${item.at}-${i}`} item={item} />
            ))}
          </SettingsSection>
        ) : null}

        <AppText
          className="px-4 text-[13px] leading-[18px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t("billing.footer")}
        </AppText>
      </>
    );
  }

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader
        title={t("billing.title")}
        onBack={() => (router.canGoBack() ? router.back() : router.navigate("/settings"))}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}
      >
        {content}
      </ScrollView>
    </View>
  );
}

function BalanceCard({ status }: { status: BillingStatus }) {
  const { t } = useTranslation();
  const format = useBillingFormat();
  const { credits } = status;
  return (
    <View className="mb-7 rounded-[20px] border border-line bg-sheet px-5 py-5 dark:border-line-dark dark:bg-sheet-dark">
      <AppText className="text-[14px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
        {t("billing.available")}
      </AppText>
      <AppText
        weight="extrabold"
        className="mt-1 text-[40px] leading-[46px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left", letterSpacing: -0.6 }}
      >
        {format.count(credits.available)}
      </AppText>
      <View className="mt-3 gap-1">
        <AppText className="text-[14px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
          {credits.subscriptionExpiresAt && credits.subscription > 0
            ? t("billing.fromPlan", {
                count: format.count(credits.subscription),
                date: format.date(credits.subscriptionExpiresAt),
              })
            : t("billing.fromPlanNoDate", { count: format.count(credits.subscription) })}
        </AppText>
        <AppText className="text-[14px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
          {t("billing.bought", { count: format.count(credits.topUp) })}
        </AppText>
      </View>
    </View>
  );
}

const ACTIVITY_ICON = {
  grant: { ios: "plus.circle.fill", android: "add_circle" },
  spend: { ios: "sparkles", android: "auto_awesome" },
  refund: { ios: "arrow.uturn.backward.circle.fill", android: "undo" },
  expire: { ios: "clock.fill", android: "schedule" },
  revoke: { ios: "minus.circle.fill", android: "remove_circle" },
  trial: { ios: "gift.fill", android: "redeem" },
} as const;

function ActivityRow({ item }: { item: LedgerItem }) {
  const { t } = useTranslation();
  const format = useBillingFormat();
  // What each spend paid for: the report, an update, Next steps, a document.
  const key =
    item.type === "grant"
      ? `grant_${item.source ?? "adjustment"}`
      : item.type === "spend"
        ? `spend_${item.operation ?? "analysis"}`
        : item.type;
  return (
    <SettingsRow
      icon={ACTIVITY_ICON[item.type]}
      label={t(`billing.activityItem.${key}` as "billing.activityItem.spend_analysis")}
      value={`${item.amount !== 0 ? `${format.signed(item.amount)} · ` : ""}${format.date(item.at)}`}
    />
  );
}

function PlanSkeleton() {
  return (
    <SkeletonScreen>
      <View className="mb-7 rounded-[20px] border border-line bg-sheet px-5 py-5 dark:border-line-dark dark:bg-sheet-dark">
        <Skeleton height={14} width={150} />
        <View className="mt-3">
          <Skeleton height={40} width={64} radius={10} />
        </View>
        <View className="mt-4 gap-2">
          <Skeleton height={14} width="70%" />
          <Skeleton height={14} width="55%" />
        </View>
      </View>
      {[3, 4].map((rows, s) => (
        <View key={s} className="mb-7">
          <View className="mb-2 px-4">
            <Skeleton height={12} width={110} />
          </View>
          <View className="overflow-hidden rounded-[18px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
            {Array.from({ length: rows }, (_, i) => (
              <View key={i} className="min-h-[54px] flex-row items-center gap-3 px-4">
                <Skeleton height={32} width={32} radius={9} />
                <Skeleton height={15} width="50%" />
              </View>
            ))}
          </View>
        </View>
      ))}
    </SkeletonScreen>
  );
}
