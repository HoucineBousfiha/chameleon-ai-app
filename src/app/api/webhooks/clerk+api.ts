import type { UserJSON } from "@clerk/backend";
import { verifyWebhook } from "@clerk/backend/webhooks";

import type { ClerkUserPayload } from "@/server/inngest/clerk-events";
import { inngest } from "@/server/inngest/client";
import { serverEnv } from "@/server/env";
import { Sentry, withSentry } from "@/server/sentry";

// Clerk → our backend. Every delivery is signature-checked (Svix) with
// CLERK_WEBHOOK_SIGNING_SECRET before anything else; this route needs no
// session (webhooks carry none). The work itself runs in Inngest: this route
// only verifies and hands off, so Clerk gets a fast answer.
//
// Responses: 400 bad signature, 503 if Inngest is unreachable (Clerk retries
// the delivery later), 200 otherwise.

function toPayload(user: UserJSON): ClerkUserPayload {
  const primary = user.email_addresses.find(
    (address) => address.id === user.primary_email_address_id,
  );
  return {
    id: user.id,
    email: primary?.email_address.toLowerCase() ?? null,
    emailVerified: primary?.verification?.status === "verified",
    firstName: user.first_name,
    lastName: user.last_name,
    imageUrl: user.has_image ? user.image_url : null,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}

export const POST = withSentry(
  "/api/webhooks/clerk",
  async (request: Request) => {
    // Read outside the try: a missing secret is our fault, so answer 500 and
    // Clerk keeps retrying until it's fixed, instead of a 400 that drops it.
    const signingSecret = serverEnv("CLERK_WEBHOOK_SIGNING_SECRET");
    let event;
    try {
      event = await verifyWebhook(request, { signingSecret });
    } catch (error) {
      // Unsigned or tampered requests end here. Don't echo details back.
      Sentry.captureException(error, {
        tags: { webhook: "clerk" },
        level: "warning",
      });
      return new Response("Invalid signature", { status: 400 });
    }

    // Svix delivery id: the same for every retry of one event, so Inngest
    // stores and runs it once however often Clerk retries.
    const deliveryId = request.headers.get("svix-id");
    const id = deliveryId ? `clerk-${deliveryId}` : undefined;

    try {
      switch (event.type) {
        case "user.created":
        case "user.updated":
          await inngest.send({
            id,
            name: `clerk/${event.type}`,
            data: toPayload(event.data),
          });
          break;
        case "user.deleted":
          if (event.data.id) {
            await inngest.send({
              id,
              name: "clerk/user.deleted",
              data: { id: event.data.id },
            });
          }
          break;
        default:
          // Subscribed to something we don't handle: acknowledge, do nothing.
          break;
      }
    } catch (error) {
      // Inngest unreachable: answer 503 so Clerk retries the delivery later.
      Sentry.captureException(error, { tags: { webhook: "clerk" } });
      return new Response("Retry later", { status: 503 });
    }

    return new Response("OK", { status: 200 });
  },
);
