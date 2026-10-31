// How AI credits work (PLAN.md Phase 11): what one credit buys, feature by
// feature. Opened from the paywall, the credits screen and every cost line
// ("Uses AI credits: 6"). Every number comes from the server's own pricing
// (GET /api/billing), so this page can never disagree with what's charged.
import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StatusPanel } from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import { Skeleton, SkeletonScreen, SkeletonText } from "@/components/ui/skeleton";
import { useGetToken } from "@/lib/auth/use-get-token";
import { useBilling } from "@/lib/billing/api";
import { useBillingFormat } from "@/lib/billing/format";
import { reportCost, type BillingStatus } from "@/lib/billing/model";
import { usePalette } from "@/theme/use-palette";

/** The worked example: a typical incident. */
const EXAMPLE = { videoSeconds: 60, photos: 3, voiceNotes: 1 };

export default function CreditsInfoScreen() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { isLoaded, isSignedIn } = useAuth();
  const getToken = useGetToken();
  const { state, refresh } = useBilling(getToken, !!isSignedIn);

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.replace("/sign-in");
  }, [isLoaded, isSignedIn]);

  let content;
  if (state.kind === "loading" || state.kind === "signed-out") {
    content = <CreditsInfoSkeleton />;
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
    content = <Explanation status={state.status} />;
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
            {t("billing.explain.title")}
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
        <AppText
          className="mt-2 text-[15px] leading-[21px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {t("billing.explain.intro")}
        </AppText>
        {content}
      </ScrollView>
    </View>
  );
}

function Explanation({ status }: { status: BillingStatus }) {
  const { t } = useTranslation();
  const format = useBillingFormat();
  const { pricing } = status;
  const r = pricing.report;
  const example = reportCost(pricing, EXAMPLE, "analysis").total;
  const weekly = status.plans.find((p) => p.plan === "weekly");
  const yearly = status.plans.find((p) => p.plan === "yearly");
  const packs = [...status.packs].sort((a, b) => a.credits - b.credits);

  return (
    <>
      <SectionTitle text={t("billing.explain.usesTitle")} />
      <Card>
        <CostRow
          icon={{ ios: "doc.text.magnifyingglass", android: "plagiarism" }}
          title={t("billing.explain.report.title")}
          value={t("billing.explain.from", { count: format.count(r.base) })}
          lines={[
            t("billing.explain.report.base", { count: format.count(r.base) }),
            t("billing.explain.report.video", { seconds: format.count(r.videoSecondsPerCredit) }),
            t("billing.explain.report.photos", { count: format.count(r.photosPerCredit) }),
            t("billing.explain.report.voice", { count: format.count(r.voiceNote) }),
          ]}
        />
        <Divider />
        <CostRow
          icon={{ ios: "arrow.triangle.2.circlepath", android: "sync" }}
          title={t("billing.explain.update.title")}
          value={t("billing.explain.from", { count: format.count(pricing.updateBase) })}
          lines={[t("billing.explain.update.body", { count: format.count(pricing.updateBase) })]}
        />
        <Divider />
        <CostRow
          icon={{ ios: "list.bullet.clipboard", android: "checklist" }}
          title={t("billing.explain.guidance.title")}
          value={format.count(pricing.guidance.withSources)}
          lines={[
            t("billing.explain.guidance.body"),
            t("billing.explain.guidance.basic", { count: format.count(pricing.guidance.basic) }),
          ]}
        />
        <Divider />
        <CostRow
          icon={{ ios: "doc.richtext", android: "article" }}
          title={t("billing.explain.document.title")}
          value={format.count(pricing.document)}
          lines={[t("billing.explain.document.body")]}
        />
      </Card>

      <SectionTitle text={t("billing.explain.exampleTitle")} />
      <Card>
        <View className="gap-2 px-4 py-3.5">
          <AppText className="text-[15px] leading-[21px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {t("billing.explain.example", {
              seconds: format.count(EXAMPLE.videoSeconds),
              photos: format.count(EXAMPLE.photos),
              report: format.count(example),
              guidance: format.count(pricing.guidance.withSources),
            })}
          </AppText>
          <AppText weight="semibold" className="text-[15px] text-electric dark:text-electric-dark" style={{ textAlign: "left" }}>
            {t("billing.explain.exampleTotal", {
              count: format.count(example + pricing.guidance.withSources),
            })}
          </AppText>
        </View>
      </Card>

      {status.trial === "available" ? (
        <Note
          icon={{ ios: "gift.fill", android: "redeem" }}
          title={t("billing.explain.trialTitle")}
          body={t("billing.explain.trial")}
        />
      ) : null}
      <Note
        icon={{ ios: "checkmark.seal.fill", android: "verified" }}
        title={t("billing.explain.freeTitle")}
        body={t("billing.explain.free")}
      />
      <Note
        icon={{ ios: "hand.raised.fill", android: "pan_tool" }}
        title={t("billing.explain.fairTitle")}
        body={t("billing.explain.fair")}
      />

      <SectionTitle text={t("billing.explain.getTitle")} />
      <Card>
        <View className="gap-1.5 px-4 py-3.5">
          {weekly ? <Bullet text={t("billing.explain.getWeekly", { count: format.count(weekly.allowance) })} /> : null}
          {yearly ? <Bullet text={t("billing.explain.getYearly", { count: format.count(yearly.allowance) })} /> : null}
          {packs.length ? (
            <Bullet
              text={t("billing.explain.getPacks", {
                list: packs.map((p) => format.count(p.credits)).join(" · "),
              })}
            />
          ) : null}
        </View>
      </Card>
    </>
  );
}

function SectionTitle({ text }: { text: string }) {
  return (
    <AppText
      weight="semibold"
      accessibilityRole="header"
      className="mb-2 mt-6 px-1 text-[13px] text-muted dark:text-muted-dark"
      style={{ textAlign: "left" }}
    >
      {text}
    </AppText>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <View className="overflow-hidden rounded-[18px] border border-line bg-canvas dark:border-line-dark dark:bg-canvas-dark">
      {children}
    </View>
  );
}

function Divider() {
  return <View className="ms-14 h-px bg-line dark:bg-line-dark" />;
}

function CostRow({
  icon,
  title,
  value,
  lines,
}: {
  icon: SymbolViewProps["name"];
  title: string;
  value: string;
  lines: string[];
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <View
      accessible
      accessibilityLabel={`${title}. ${t("billing.explain.valueLabel", { value })}. ${lines.join(". ")}`}
      className="flex-row items-start gap-3 px-4 py-3.5"
    >
      <View className="mt-0.5 h-7 w-7 items-center justify-center rounded-full bg-select dark:bg-select-dark">
        <SymbolView name={icon} size={14} tintColor={palette.electric} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <AppText weight="semibold" className="flex-1 text-[16px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {title}
          </AppText>
          <View className="flex-row items-center gap-1 rounded-full bg-select px-2.5 py-1 dark:bg-select-dark">
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={10} tintColor={palette.electric} />
            <AppText weight="bold" className="text-[13px] text-electric dark:text-electric-dark">
              {value}
            </AppText>
          </View>
        </View>
        <View className="mt-1 gap-0.5">
          {lines.map((line) => (
            <AppText key={line} className="text-[13px] leading-[19px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
              {line}
            </AppText>
          ))}
        </View>
      </View>
    </View>
  );
}

function Note({ icon, title, body }: { icon: SymbolViewProps["name"]; title: string; body: string }) {
  const { palette } = usePalette();
  return (
    <View className="mt-3 flex-row items-start gap-3 rounded-[18px] border border-line bg-canvas px-4 py-3.5 dark:border-line-dark dark:bg-canvas-dark">
      <SymbolView name={icon} size={18} tintColor={palette.electric} />
      <View className="flex-1">
        <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
          {title}
        </AppText>
        <AppText className="mt-0.5 text-[13px] leading-[19px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {body}
        </AppText>
      </View>
    </View>
  );
}

function Bullet({ text }: { text: string }) {
  return (
    <View className="flex-row items-start gap-2">
      <AppText className="text-[14px] leading-[20px] text-electric dark:text-electric-dark">•</AppText>
      <AppText className="flex-1 text-[14px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
        {text}
      </AppText>
    </View>
  );
}

/** Same blocks as the loaded page: four cost rows, the example, notes. */
function CreditsInfoSkeleton() {
  return (
    <SkeletonScreen>
      <View className="mb-2 mt-6">
        <Skeleton height={12} width={120} />
      </View>
      <View className="overflow-hidden rounded-[18px] border border-line dark:border-line-dark">
        {[0, 1, 2, 3].map((i) => (
          <View key={i} className="flex-row items-start gap-3 px-4 py-3.5">
            <Skeleton height={28} width={28} radius={14} />
            <View className="flex-1 gap-2">
              <View className="flex-row items-center justify-between">
                <Skeleton height={16} width="45%" />
                <Skeleton height={22} width={52} radius={11} />
              </View>
              <SkeletonText lines={i === 0 ? 4 : 2} lineHeight={13} />
            </View>
          </View>
        ))}
      </View>
      <View className="mb-2 mt-6">
        <Skeleton height={12} width={90} />
      </View>
      <Skeleton height={84} radius={18} />
      <View className="mt-3">
        <Skeleton height={68} radius={18} />
      </View>
      <View className="mt-3">
        <Skeleton height={68} radius={18} />
      </View>
    </SkeletonScreen>
  );
}
