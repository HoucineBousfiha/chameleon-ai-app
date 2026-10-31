import {
  feedbackParams,
  type ReportReason,
  type ReportRefs,
  type ReportTarget,
} from "@/lib/feedback/model";
import { Sentry } from "@/lib/sentry";

export * from "@/lib/feedback/model";

// In-app reports, sent as Sentry user feedback (Sentry → User Feedback),
// one inbox for everything people flag. Required by Google Play for apps
// with AI-generated content (report offensive or wrong output without
// leaving the app) and expected by Apple (a way to report problems).
//
// Privacy: a report carries what the person typed, the reason they picked,
// and references to find the item (incident id, report or plan version,
// document kind, place id). Never incident content, evidence or AI text;
// their email only if they chose "let us reply".

/** False when reports can't be sent (Sentry isn't set up in this build). */
export function sendReport(report: {
  target: ReportTarget;
  reason: ReportReason;
  message: string;
  email: string | null;
  refs: ReportRefs;
}): boolean {
  if (!Sentry.getClient()) return false;
  Sentry.captureFeedback(feedbackParams(report));
  return true;
}
