import { asc, eq, inArray } from "drizzle-orm";

import { db } from "@/server/db/client";
import {
  evidenceAccessLog,
  evidenceItems,
  guidancePlans,
  guidanceProgress,
  incidentDocuments,
  incidents,
  keyBackups,
  notifications,
  pushTokens,
  reportEmails,
  reports,
  users,
} from "@/server/db/schema";

// "Download my data" (Settings → Privacy): everything the server holds
// about the person, in a readable JSON file (Morocco's law 09-08: a right
// of access). Columns are chosen one by one, so only what's meant to leave
// does: never encryption keys (wrapped or sealed), storage paths, provider
// ids, AI token counts, or the recovery backup's content (only that one
// exists). Evidence files stay encrypted and aren't included.

export async function exportAccount(userId: string) {
  const [account] = await db()
    .select({
      email: users.email,
      emailVerified: users.emailVerified,
      firstName: users.firstName,
      lastName: users.lastName,
      createdAt: users.clerkCreatedAt,
      readyEmails: users.readyEmails,
      disclaimerVersion: users.disclaimerVersion,
      disclaimerAcceptedAt: users.disclaimerAcceptedAt,
    })
    .from(users)
    .where(eq(users.clerkUserId, userId));

  const incidentRows = await db()
    .select({
      id: incidents.id,
      type: incidents.type,
      description: incidents.description,
      occurredAt: incidents.occurredAt,
      occurredAtSource: incidents.occurredAtSource,
      city: incidents.city,
      language: incidents.language,
      regionCountry: incidents.regionCountry,
      regionSource: incidents.regionSource,
      status: incidents.status,
      analysisVersion: incidents.analysisVersion,
    })
    .from(incidents)
    .where(eq(incidents.userId, userId))
    .orderBy(asc(incidents.occurredAt));
  const ids = incidentRows.map((i) => i.id);
  const byIncident = <T extends { incidentId: string }>(rows: T[]) => {
    const map = new Map<string, Omit<T, "incidentId">[]>();
    for (const { incidentId, ...rest } of rows) {
      map.set(incidentId, [...(map.get(incidentId) ?? []), rest]);
    }
    return map;
  };

  const [evidence, reportRows, plans, progress, documents, custody] = ids.length
    ? await Promise.all([
        db()
          .select({
            incidentId: evidenceItems.incidentId,
            id: evidenceItems.id,
            kind: evidenceItems.kind,
            mime: evidenceItems.mime,
            sizeBytes: evidenceItems.sizeBytes,
            durationMs: evidenceItems.durationMs,
            capturedAt: evidenceItems.capturedAt,
            encryption: evidenceItems.encryption,
            uploadStatus: evidenceItems.uploadStatus,
          })
          .from(evidenceItems)
          .where(inArray(evidenceItems.incidentId, ids)),
        db()
          .select({
            incidentId: reports.incidentId,
            version: reports.version,
            language: reports.language,
            content: reports.content,
            answers: reports.answers,
          })
          .from(reports)
          .where(inArray(reports.incidentId, ids))
          .orderBy(asc(reports.version)),
        db()
          .select({
            incidentId: guidancePlans.incidentId,
            version: guidancePlans.version,
            language: guidancePlans.language,
            jurisdiction: guidancePlans.jurisdiction,
            status: guidancePlans.status,
            content: guidancePlans.content,
            answers: guidancePlans.answers,
          })
          .from(guidancePlans)
          .where(inArray(guidancePlans.incidentId, ids))
          .orderBy(asc(guidancePlans.version)),
        db()
          .select({
            incidentId: guidanceProgress.incidentId,
            actionType: guidanceProgress.actionType,
            status: guidanceProgress.status,
            markedBy: guidanceProgress.markedBy,
            history: guidanceProgress.history,
          })
          .from(guidanceProgress)
          .where(inArray(guidanceProgress.incidentId, ids)),
        db()
          .select({
            incidentId: incidentDocuments.incidentId,
            kind: incidentDocuments.kind,
            status: incidentDocuments.status,
            content: incidentDocuments.content,
            reviewedAt: incidentDocuments.reviewedAt,
          })
          .from(incidentDocuments)
          .where(inArray(incidentDocuments.incidentId, ids)),
        db()
          .select({
            incidentId: evidenceAccessLog.incidentId,
            seq: evidenceAccessLog.seq,
            evidenceId: evidenceAccessLog.evidenceId,
            action: evidenceAccessLog.action,
            at: evidenceAccessLog.at,
            detail: evidenceAccessLog.detail,
            hash: evidenceAccessLog.hash,
          })
          .from(evidenceAccessLog)
          .where(inArray(evidenceAccessLog.incidentId, ids))
          .orderBy(asc(evidenceAccessLog.seq)),
      ])
    : [[], [], [], [], [], []];

  const [emails, devices, backup, inbox] = await Promise.all([
    db()
      .select({
        incidentId: reportEmails.incidentId,
        reportVersion: reportEmails.reportVersion,
        toSelf: reportEmails.toSelf,
        recipientDomain: reportEmails.recipientDomain,
        sentAt: reportEmails.createdAt,
      })
      .from(reportEmails)
      .where(eq(reportEmails.userId, userId)),
    db()
      .select({ platform: pushTokens.platform, language: pushTokens.language })
      .from(pushTokens)
      .where(eq(pushTokens.userId, userId)),
    db()
      .select({ userId: keyBackups.userId })
      .from(keyBackups)
      .where(eq(keyBackups.userId, userId)),
    db()
      .select({
        kind: notifications.kind,
        incidentId: notifications.incidentId,
        documentKind: notifications.documentKind,
        sentAt: notifications.createdAt,
        readAt: notifications.readAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(asc(notifications.createdAt)),
  ]);

  const e = byIncident(evidence);
  const r = byIncident(reportRows);
  const p = byIncident(plans);
  const g = byIncident(progress);
  const d = byIncident(documents);
  const c = byIncident(custody);

  return {
    account: account ?? null,
    recoveryPassphraseSet: backup.length > 0,
    notificationDevices: devices,
    notifications: inbox,
    reportsEmailed: emails,
    incidents: incidentRows.map((incident) => ({
      ...incident,
      evidence: e.get(incident.id) ?? [],
      reports: r.get(incident.id) ?? [],
      nextSteps: p.get(incident.id) ?? [],
      progress: g.get(incident.id) ?? [],
      documents: d.get(incident.id) ?? [],
      chainOfCustody: c.get(incident.id) ?? [],
    })),
  };
}
