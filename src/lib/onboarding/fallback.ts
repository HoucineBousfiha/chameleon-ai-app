import type { TFunction } from "i18next";

import type { Answers, Personalized, PlanFeature } from "@/lib/onboarding/model";

// The journey's personal text without the AI (offline, or the server said
// no): the same shape, from translated copy chosen by the person's answers. The
// practice report is the explainer's car scene, so its scene is the accident.

const HARDEST_PLAN: Record<NonNullable<Answers["hardest"]>, PlanFeature[]> = {
  what_to_do: ["emergency", "record", "plan"],
  proof: ["record", "seal", "report"],
  rights: ["record", "report", "plan"],
  calm: ["fast_access", "record", "emergency"],
  paperwork: ["record", "report", "documents"],
};

export function fallbackPersonalization(t: TFunction, answers: Answers): Personalized {
  const hardest = answers.hardest ?? "what_to_do";
  const mock = "demo.explainer.mock";
  return {
    headline: t(`onboarding.journey.fallback.headline.${hardest}`),
    mirror: t("onboarding.journey.fallback.mirror", {
      worries: answers.worries
        .map((w) => t(`onboarding.journey.worries.${w}.label`))
        .join(t("onboarding.journey.listSeparator")),
      hardest: t(`onboarding.journey.hardest.${hardest}.label`),
    }),
    plan: HARDEST_PLAN[hardest].map((feature) => ({
      feature,
      title: t(`onboarding.journey.fallback.plan.${feature}.title`),
      detail: t(`onboarding.journey.fallback.plan.${feature}.detail`),
    })),
    practice: {
      observed: [t(`${mock}.seen1`), t(`${mock}.seen2`)],
      possible: t(`${mock}.maybe1`),
      question: t(`${mock}.question`),
      ifYes: t(`${mock}.witness`),
      ifNo: t("onboarding.journey.fallback.noWitness"),
    },
  };
}
