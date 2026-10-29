import type { OutgoingEmail } from "@/server/email/resend";
import { reportEmail } from "@/server/email/report-email";
import { isIncidentId } from "@/server/incidents/service";
import type { IncidentStore } from "@/server/incidents/store";

// POST /api/incidents/:id/email: send the report, as a PDF made on the
// device, to the person's own address or to one address they type. Guards,
// since this sends mail from our domain:
// - only the incident's owner, only once a report exists;
// - the email itself is built here from the stored report: the app sends
//   only the PDF, which must really be a PDF and not too large;
// - at most DAILY_LIMIT emails per person per 24 h;
// - a message to someone else names the sender and replies go to them.

export const DAILY_LIMIT = 10;
/** Base64 of a PDF of about 7 MB. */
const MAX_PDF_BASE64 = 10_000_000;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export type EmailDeps = {
  store: Pick<
    IncidentStore,
    "getIncident" | "latestReport" | "countReportEmails" | "recordReportEmail"
  >;
  mailer: { send(email: OutgoingEmail): Promise<{ id: string }> };
  /** The person's own (verified) address, from their account. */
  accountEmail(userId: string): Promise<string | null>;
  /** Public ImageKit endpoint for the logo in the email. */
  assetsEndpoint: string;
  now(): Date;
  newId(): string;
};

export type EmailResult =
  | { status: 200; body: { status: "sent"; to: string } }
  | {
      status: 400 | 404 | 409 | 422 | 429 | 502;
      body: {
        error:
          | "invalid"
          | "not_found"
          | "no_report"
          | "invalid_email"
          | "no_account_email"
          | "invalid_pdf"
          | "rate_limited"
          | "send_failed";
      };
    };

/** First bytes of the PDF, decoded: it must start with "%PDF-". */
function looksLikePdf(base64: string) {
  try {
    return atob(base64.slice(0, 12)).startsWith("%PDF-");
  } catch {
    return false;
  }
}

export async function sendReportByEmail(
  deps: EmailDeps,
  userId: string,
  incidentId: unknown,
  body: unknown,
): Promise<EmailResult> {
  if (!isIncidentId(incidentId)) {
    return { status: 400, body: { error: "invalid" } };
  }
  const id = incidentId.toLowerCase();
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<
    string,
    unknown
  >;
  const { to, pdfBase64, fileName } = b;
  if (
    (to !== "self" && typeof to !== "string") ||
    typeof pdfBase64 !== "string" ||
    typeof fileName !== "string" ||
    !/^[\w.-]{1,80}\.pdf$/.test(fileName)
  ) {
    return { status: 400, body: { error: "invalid" } };
  }

  const incident = await deps.store.getIncident(id);
  if (
    !incident ||
    incident.userId !== userId ||
    incident.status === "deleting"
  ) {
    return { status: 404, body: { error: "not_found" } };
  }
  const report = await deps.store.latestReport(id);
  if (!report) return { status: 409, body: { error: "no_report" } };

  if (pdfBase64.length > MAX_PDF_BASE64 || !looksLikePdf(pdfBase64)) {
    return { status: 422, body: { error: "invalid_pdf" } };
  }

  const own = await deps.accountEmail(userId);
  const toSelf = to === "self" || (!!own && to.trim().toLowerCase() === own);
  const recipient = toSelf ? own : to.trim().toLowerCase();
  if (!recipient) return { status: 422, body: { error: "no_account_email" } };
  if (!EMAIL.test(recipient)) {
    return { status: 422, body: { error: "invalid_email" } };
  }

  const now = deps.now();
  const sent = await deps.store.countReportEmails(
    userId,
    new Date(now.getTime() - DAY_MS).toISOString(),
  );
  if (sent >= DAILY_LIMIT) {
    return { status: 429, body: { error: "rate_limited" } };
  }

  const email = reportEmail({
    report: report.content,
    senderEmail: toSelf ? null : own,
    assetsEndpoint: deps.assetsEndpoint,
  });
  let providerId: string;
  try {
    ({ id: providerId } = await deps.mailer.send({
      to: recipient,
      // Replies to a shared report reach the person who shared it.
      replyTo: toSelf ? undefined : (own ?? undefined),
      subject: email.subject,
      html: email.html,
      text: email.text,
      attachments: [{ filename: fileName, content: pdfBase64 }],
    }));
  } catch {
    return { status: 502, body: { error: "send_failed" } };
  }

  await deps.store.recordReportEmail({
    id: deps.newId(),
    userId,
    incidentId: id,
    reportVersion: report.version,
    toSelf,
    recipientDomain: recipient.split("@")[1] ?? "",
    providerId,
    createdAt: now.toISOString(),
  });
  return { status: 200, body: { status: "sent", to: recipient } };
}
