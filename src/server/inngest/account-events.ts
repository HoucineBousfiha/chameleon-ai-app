import { eventType, staticSchema } from "inngest";

// Sent by /api/account/delete after the session is verified. The user id
// comes from the verified token, never from the request body.
export const accountDeletionRequested = eventType(
  "account/deletion.requested",
  { schema: staticSchema<{ userId: string }>() },
);
