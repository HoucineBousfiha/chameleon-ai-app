import { useTranslation } from "react-i18next";
import { View } from "react-native";

import {
  Badge,
  ContentText,
  LinkButton,
  Row,
  SourceText,
} from "@/components/report/report-parts";
import { AppText } from "@/components/ui/app-text";
import type { EvidenceEntry, Observation } from "@/lib/reports/model";
import { evidenceName, offsetLabel } from "@/lib/reports/presentation";

/**
 * One finding: whether it's observed or an interpretation, where it is in
 * the evidence (approximate offset), any readable text or speech (as said,
 * then translated), what makes it uncertain, and a link to the original.
 */
export function ObservationItem({
  observation: o,
  evidence,
  first,
  onOpen,
}: {
  observation: Observation;
  evidence: EvidenceEntry | undefined;
  first?: boolean;
  /** Opens the original evidence at this moment; absent if not on the phone. */
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  const offset = offsetLabel(t, o);
  const name = evidence ? evidenceName(t, evidence) : null;

  return (
    <Row first={first}>
      <View className="flex-row flex-wrap items-center gap-1.5">
        <Badge
          label={t(`report.basis.${o.basis}`)}
          tone={o.basis === "observed" ? "observed" : "interpretation"}
        />
        {name ? (
          <Badge label={offset ? `${name} · ${offset}` : name} tone="neutral" />
        ) : null}
      </View>

      <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
        {o.description}
      </ContentText>

      {o.visibleText ? (
        <View className="rounded-[10px] bg-canvas px-3 py-2 dark:bg-canvas-dark">
          <AppText
            className="text-[12px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {t("report.visibleText")}
          </AppText>
          <SourceText className="text-[15px] text-ink dark:text-ink-dark">
            {o.visibleText}
          </SourceText>
        </View>
      ) : null}

      {o.quote ? (
        <View className="border-s-2 border-electric ps-3 dark:border-electric-dark">
          <AppText
            className="text-[12px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {t("report.asSaid")}
          </AppText>
          <SourceText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
            {`“${o.quote.original}”`}
          </SourceText>
          {o.quote.translation ? (
            <>
              <AppText
                className="mt-1 text-[12px] text-muted dark:text-muted-dark"
                style={{ textAlign: "left" }}
              >
                {t("report.translation")}
              </AppText>
              <ContentText className="text-[14px] leading-[20px] text-ink dark:text-ink-dark">
                {o.quote.translation}
              </ContentText>
            </>
          ) : null}
        </View>
      ) : null}

      {o.uncertainty ? (
        <ContentText className="text-[13px] leading-[19px] text-muted dark:text-muted-dark">
          {t("report.uncertainty", { text: o.uncertainty })}
        </ContentText>
      ) : null}

      {onOpen && name ? (
        <LinkButton
          label={
            evidence?.kind === "photo"
              ? t("report.viewPhoto")
              : t("report.viewClip")
          }
          icon={
            evidence?.kind === "photo"
              ? { ios: "photo", android: "photo" }
              : { ios: "play.rectangle.fill", android: "smart_display" }
          }
          onPress={onOpen}
        />
      ) : null}
    </Row>
  );
}
