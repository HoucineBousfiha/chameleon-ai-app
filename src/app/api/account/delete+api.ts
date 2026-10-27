import { authenticate } from "@/server/auth";
import { inngest } from "@/server/inngest/client";
import { Sentry, withSentry } from "@/server/sentry";

// Delete my account. Only the signed-in person can delete their own account:
// the id comes from the verified session token, nothing in the body is
// trusted. The deletion runs in Inngest (retried until done); asking twice
// queues it once.

export const POST = withSentry(
  "/api/account/delete",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;

    try {
      await inngest.send({
        id: `account-deletion-${auth.userId}`,
        name: "account/deletion.requested",
        data: { userId: auth.userId },
      });
    } catch (error) {
      Sentry.captureException(error, { tags: { route: "account-delete" } });
      return Response.json({ error: "Unavailable" }, { status: 503 });
    }

    return Response.json({ status: "deleting" }, { status: 202 });
  },
);
