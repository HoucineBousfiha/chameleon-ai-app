import type { AppLanguage } from "@/i18n/languages";
import { pushUrl, type PushKind } from "@/lib/push/model";
import { READY_EMAIL_KINDS, readyEmail, type ReadyEmailKind } from "@/server/email/ready-email";
import { permanentRefusal, type OutgoingEmail } from "@/server/email/resend";
import type { IncidentStore } from "@/server/incidents/store";

// The email fallback for notifications: a report that's ready (or couldn't
// be finished) is emailed only when the notification reached no device —
// none registered, notifications turned off, or every device rejected — so
// nobody gets both. The person can turn these emails off (Settings →
// Notifications).

export type ReadyEmailDeps = {
  store: Pick<IncidentStore, "getIncident">;
  readyEmailsEnabled(userId: string): Promise<boolean>;
  accountEmail(userId: string): Promise<string | null>;
  mailer: { send(email: OutgoingEmail): Promise<{ id: string }> };
  assetsEndpoint: string;
  /** An https link that opens the app on a screen, or null (no button). */
  openLink(path: string, language: AppLanguage): string | null;
  /**
   * Development: every ready email goes to this address instead
   * (EMAIL_TEST_RECIPIENT), e.g. the Resend account's own address while no
   * sending domain is verified. Never set in production.
   */
  testRecipient?: string | null;
};

export type ReadyEmailOutcome =
  | "sent"
  | "reached_a_device"
  | "not_emailed_kind"
  | "incident_gone"
  | "turned_off"
  | "no_verified_email"
  | "sent_to_test_inbox"
  /** Resend refused it (e.g. 403: sender domain not verified). Not retried. */
  | `rejected_${number}`;

const emailed = (kind: PushKind): kind is ReadyEmailKind =>
  (READY_EMAIL_KINDS as readonly string[]).includes(kind);

export async function emailIfUnreached(
  deps: ReadyEmailDeps,
  request: {
    userId: string;
    kind: PushKind;
    incidentId?: string;
    /** Notifications the push service accepted. */
    sent: number;
    /** Same key, same email: a retried job never emails twice. */
    idempotencyKey: string;
  },
): Promise<ReadyEmailOutcome> {
  if (request.sent > 0) return "reached_a_device";
  if (!emailed(request.kind) || !request.incidentId) return "not_emailed_kind";
  const incident = await deps.store.getIncident(request.incidentId);
  if (!incident || incident.userId !== request.userId || incident.status === "deleting") {
    return "incident_gone";
  }
  if (!(await deps.readyEmailsEnabled(request.userId))) return "turned_off";
  const to = await deps.accountEmail(request.userId);
  if (!to) return "no_verified_email";
  const email = readyEmail({
    kind: request.kind,
    language: incident.language,
    assetsEndpoint: deps.assetsEndpoint,
    // "Open my report": the same screen the notification would open.
    link: deps.openLink(pushUrl(request.kind, { incidentId: incident.id }), incident.language),
  });
  const recipient = deps.testRecipient || to;
  try {
    await deps.mailer.send({ to: recipient, ...email, idempotencyKey: request.idempotencyKey });
  } catch (error) {
    const status = permanentRefusal(error);
    if (status !== null) return `rejected_${status}`;
    throw error;
  }
  return recipient === to ? "sent" : "sent_to_test_inbox";
}
