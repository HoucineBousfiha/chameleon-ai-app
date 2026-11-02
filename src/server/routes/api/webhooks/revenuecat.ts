import {
  authorized,
  parseEvent,
  recordOf,
  validSignature,
} from "@/server/billing/webhook";
import { liveBillingStore } from "@/server/billing/live";
import { serverEnv } from "@/server/env";
import { inngest } from "@/server/inngest/client";
import { capturePaymentError, Sentry, withSentry } from "@/server/sentry";

// RevenueCat → our backend. No session (webhooks carry none): the
// Authorization header must match REVENUECAT_WEBHOOK_AUTH, and when
// REVENUECAT_WEBHOOK_SIGNING_SECRET is set the HMAC signature must match
// too. The verified event is recorded by its id (a retried delivery is
// recognised) and processed in Inngest, so the answer is immediate.
//
// Responses: 401 not from RevenueCat, 400 not an event, 503 storage or
// Inngest unreachable (RevenueCat retries), 200 otherwise.

export const POST = withSentry("/api/webhooks/revenuecat", async (request: Request) => {
  // Read outside any try: a missing secret is our fault, answer 500 so
  // RevenueCat keeps retrying until it's fixed.
  const secret = serverEnv("REVENUECAT_WEBHOOK_AUTH");
  if (!authorized(request.headers.get("authorization"), secret)) {
    Sentry.captureMessage("RevenueCat webhook: bad authorization", {
      level: "warning",
      tags: { webhook: "revenuecat" },
    });
    return new Response("Unauthorized", { status: 401 });
  }
  const raw = await request.text();
  const signingSecret = process.env.REVENUECAT_WEBHOOK_SIGNING_SECRET?.trim();
  if (
    signingSecret &&
    !(await validSignature(
      request.headers.get("x-revenuecat-webhook-signature"),
      raw,
      signingSecret,
      new Date(),
    ))
  ) {
    return new Response("Invalid signature", { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const event = parseEvent(body);
  if (!event) return new Response("Bad request", { status: 400 });

  try {
    const record = recordOf(event);
    const isNew = await liveBillingStore.recordEvent(record);
    if (!isNew) {
      const existing = await liveBillingStore.getEvent(event.id);
      if (existing && existing.status !== "received") return new Response("OK", { status: 200 });
    }
    // Same id for every retry: Inngest runs it once.
    await inngest.send({
      id: `revenuecat-${event.id}`,
      name: "billing/revenuecat.received",
      data: { eventId: event.id, userId: record.userId },
    });
  } catch (error) {
    capturePaymentError(error, { operation: "webhook" });
    return new Response("Retry later", { status: 503 });
  }
  return new Response("OK", { status: 200 });
});
