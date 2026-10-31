import type { Database } from "@/server/billing/store";
import { db } from "@/server/db/client";
import { notificationStore } from "@/server/notifications/store";

// The notification inbox on Neon.

export const liveNotificationStore = notificationStore(
  () => db() as unknown as Database,
);
