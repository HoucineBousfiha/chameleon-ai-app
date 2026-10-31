// What an in-app report contains (src/lib/feedback/report.ts sends it).
// Shared with the tests; no React Native imports here.

export const REPORT_TARGETS = [
  "ai_report",
  "ai_plan",
  "ai_document",
  "place",
  "emergency_numbers",
  "app",
] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

const AI_REASONS = ["harmful", "inaccurate", "missing", "other"] as const;

export const REASONS = {
  ai_report: AI_REASONS,
  ai_plan: [...AI_REASONS.slice(0, 3), "official_info", "other"],
  ai_document: AI_REASONS,
  place: ["wrong_place", "wrong_phone", "closed", "other"],
  emergency_numbers: ["wrong_number", "missing_number", "other"],
  app: ["bug", "suggestion", "other"],
} as const satisfies Record<ReportTarget, readonly string[]>;

export type ReportReason = (typeof REASONS)[ReportTarget][number];

/** References to the reported item: ids and versions only. */
export type ReportRefs = Partial<
  Record<
    | "incidentId"
    | "version"
    | "documentKind"
    | "placeId"
    | "provider"
    | "country",
    string
  >
>;

export const MAX_MESSAGE = 1000;

export const isReportTarget = (v: unknown): v is ReportTarget =>
  typeof v === "string" && (REPORT_TARGETS as readonly string[]).includes(v);

/** Sentry feedback for a report: the reason, the person's words, ids. */
export function feedbackParams(report: {
  target: ReportTarget;
  reason: ReportReason;
  message: string;
  email: string | null;
  refs: ReportRefs;
}) {
  const text = report.message.trim().slice(0, MAX_MESSAGE);
  return {
    // Sentry needs a message; the reason stands in when nothing was typed.
    message: text ? `[${report.reason}] ${text}` : `[${report.reason}]`,
    ...(report.email ? { email: report.email } : {}),
    source: `in-app:${report.target}`,
    tags: {
      report_target: report.target,
      report_reason: report.reason,
      ...Object.fromEntries(
        Object.entries(report.refs)
          .filter(([, v]) => typeof v === "string" && v.length > 0)
          .map(([k, v]) => [`report_${k}`, v!.slice(0, 100)]),
      ),
    },
  };
}
