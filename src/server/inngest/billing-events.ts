import { eventType, staticSchema } from "inngest";

// Sent by the RevenueCat webhook route once the delivery is verified and
// recorded (billing_events). Only the event id travels: the function reads
// the stored, verified event.
export const revenueCatEventReceived = eventType("billing/revenuecat.received", {
  schema: staticSchema<{ eventId: string; userId: string | null }>(),
});
