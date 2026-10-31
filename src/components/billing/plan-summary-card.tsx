import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { useGetToken } from "@/lib/auth/use-get-token";
import { useBilling } from "@/lib/billing/api";
import { useBillingFormat } from "@/lib/billing/format";
import type { BillingStatus } from "@/lib/billing/model";
import { usePalette } from "@/theme/use-palette";

/**
 * Profile → the account's plan and AI credits at a glance (from the
 * server's ledger, shared with every other billing screen): plan and its
 * renewal, credits available, when the next ones come. Tapping opens Plan &
 * credits; without a plan, "See plans" opens the paywall.
 */
export function PlanSummaryCard() {
  const { t } = useTranslation();
  const getToken = useGetToken();
  const { state, refresh } = useBilling(getToken, true);

  return (
    <View className="mb-7">
      <AppText
        weight="semibold"
        accessibilityRole="header"
        className="mb-2 px-4 text-[13px] text-muted dark:text-muted-dark"
        style={{ textAlign: "left" }}
      >
        {t("billing.title")}
      </AppText>
      {state.kind === "loaded" ? (
        <Summary status={state.status} />
      ) : state.kind === "unavailable" ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void refresh()}
          className="rounded-[20px] border border-line bg-sheet px-5 py-4 active:opacity-80 dark:border-line-dark dark:bg-sheet-dark"
        >
          <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {t("billing.unavailableTitle")}
          </AppText>
          <AppText className="mt-0.5 text-[13px] text-electric dark:text-electric-dark" style={{ textAlign: "left" }}>
            {t("billing.retry")}
          </AppText>
        </Pressable>
      ) : (
        <SummarySkeleton />
      )}
    </View>
  );
}

function Summary({ status }: { status: BillingStatus }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const format = useBillingFormat();
  const sub = status.subscription;
  const active = !!sub?.active;

  const planStatus = !sub
    ? null
    : !active
      ? t("billing.status.ended")
      : sub.billingIssue && sub.graceExpiresAt
        ? t("billing.status.billingIssue", { date: format.date(sub.graceExpiresAt) })
        : sub.expiresAt
          ? sub.willRenew
            ? t("billing.status.renews", { date: format.date(sub.expiresAt) })
            : t("billing.status.ends", { date: format.date(sub.expiresAt) })
          : null;
  const next =
    active && status.nextResetAt && status.allowance
      ? `${t("billing.nextCredits")}: ${t("billing.nextCreditsValue", {
          amount: format.count(status.allowance.amount),
          date: format.date(status.nextResetAt),
        })}`
      : null;
  const planName = sub && active ? t(`billing.plan.${sub.plan}`) : t("billing.plan.none");

  return (
    <View className="overflow-hidden rounded-[20px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          t("billing.title"),
          planName,
          planStatus,
          `${t("billing.available")}: ${format.count(status.credits.available)}`,
          next,
        ]
          .filter(Boolean)
          .join(", ")}
        onPress={() => router.push("/settings/plan")}
        className="px-5 py-4 active:bg-select dark:active:bg-select-dark"
      >
        <View className="flex-row items-center gap-3">
          <View className="h-8 w-8 items-center justify-center rounded-[9px] bg-select dark:bg-select-dark">
            <SymbolView
              name={{ ios: active ? "crown.fill" : "sparkles", android: active ? "workspace_premium" : "auto_awesome" }}
              size={17}
              tintColor={palette.electric}
            />
          </View>
          <View className="flex-1">
            <AppText weight="semibold" className="text-[16px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
              {planName}
            </AppText>
            {planStatus ? (
              <AppText className="text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                {planStatus}
              </AppText>
            ) : null}
          </View>
          <ChevronForwardIcon size={16} color={palette.muted} rtl={rtl} />
        </View>

        <View className="mt-4 flex-row items-end gap-2">
          <AppText
            weight="extrabold"
            className="text-[34px] leading-[38px] text-ink dark:text-ink-dark"
            style={{ letterSpacing: -0.6 }}
          >
            {format.count(status.credits.available)}
          </AppText>
          <AppText className="mb-1 flex-1 text-[14px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {t("billing.available")}
          </AppText>
        </View>
        {next ? (
          <AppText className="mt-1 text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {next}
          </AppText>
        ) : null}
        {!active ? (
          <AppText className="mt-1 text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {`${t("billing.trial.label")}: ${t(`billing.trial.${status.trial}`)}`}
          </AppText>
        ) : null}
      </Pressable>
      {!active ? (
        <View className="px-5 pb-4">
          <PrimaryButton label={t("billing.seePlans")} onPress={() => router.push("/paywall")} />
        </View>
      ) : null}
    </View>
  );
}

/** Same shape as the card: plan row, big number, one line. */
function SummarySkeleton() {
  return (
    <SkeletonScreen>
      <View className="rounded-[20px] border border-line bg-sheet px-5 py-4 dark:border-line-dark dark:bg-sheet-dark">
        <View className="flex-row items-center gap-3">
          <Skeleton width={32} height={32} radius={9} />
          <View className="flex-1 gap-1.5">
            <Skeleton width="40%" height={15} />
            <Skeleton width="55%" height={12} />
          </View>
        </View>
        <View className="mt-4">
          <Skeleton width={60} height={36} radius={10} />
        </View>
        <View className="mt-2">
          <Skeleton width="65%" height={12} />
        </View>
      </View>
    </SkeletonScreen>
  );
}
