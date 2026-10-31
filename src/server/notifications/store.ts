import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import type { DocumentKind } from "@/lib/guidance/model";
import type { InboxNotification } from "@/lib/notifications/model";
import type { PushKind } from "@/lib/push/model";
import type { Database } from "@/server/billing/store";
import { incidents, notifications } from "@/server/db/schema";

// The notification inbox on Postgres: Neon in production, PGlite in tests.
// Every query is scoped to one person.

/** The newest ones kept in the list; older ones stay until deleted. */
export const INBOX_LIMIT = 100;

export type NewNotification = {
  id: string;
  userId: string;
  kind: PushKind;
  incidentId?: string | null;
  documentKind?: DocumentKind | null;
};

/** No ids: every notification of the person. */
const scope = (userId: string, ids?: string[]) =>
  and(
    eq(notifications.userId, userId),
    ids ? inArray(notifications.id, ids) : undefined,
  );

export function notificationStore(database: () => Database) {
  return {
    /** Once per push event: a retried job doesn't add it twice. */
    async record(n: NewNotification) {
      await database()
        .insert(notifications)
        .values({
          id: n.id,
          userId: n.userId,
          kind: n.kind,
          incidentId: n.incidentId ?? null,
          documentKind: n.documentKind ?? null,
        })
        .onConflictDoNothing();
    },

    /**
     * Newest first, and how many are unread. A notification about an
     * incident that's gone (deleted) isn't listed: it would lead nowhere.
     */
    async list(
      userId: string,
    ): Promise<{ items: InboxNotification[]; unread: number }> {
      const live = or(
        isNull(notifications.incidentId),
        eq(incidents.userId, userId),
      );
      const rows = await database()
        .select({
          id: notifications.id,
          kind: notifications.kind,
          incidentId: notifications.incidentId,
          documentKind: notifications.documentKind,
          readAt: notifications.readAt,
          createdAt: notifications.createdAt,
          unread: sql<number>`count(*) filter (where ${notifications.readAt} is null) over ()`,
        })
        .from(notifications)
        .leftJoin(incidents, eq(incidents.id, notifications.incidentId))
        .where(and(eq(notifications.userId, userId), live))
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(INBOX_LIMIT);
      return {
        items: rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          incidentId: r.incidentId,
          documentKind: r.documentKind,
          readAt: r.readAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
        })),
        unread: Number(rows[0]?.unread ?? 0),
      };
    },

    async markRead(userId: string, at: Date, ids?: string[]) {
      await database()
        .update(notifications)
        .set({ readAt: at })
        .where(and(scope(userId, ids), isNull(notifications.readAt)));
    },

    async remove(userId: string, ids?: string[]) {
      await database().delete(notifications).where(scope(userId, ids));
    },
  };
}

export type NotificationStore = ReturnType<typeof notificationStore>;
