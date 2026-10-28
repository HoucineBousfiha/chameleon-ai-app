import { eventType, staticSchema } from "inngest";

// Events sent by our Clerk webhook (server to server; the app never sends
// these). Only the fields we store travel through Inngest.

export type ClerkUserPayload = {
  /** Clerk user ID (user_…). */
  id: string;
  email: string | null;
  emailVerified: boolean;
  firstName: string | null;
  lastName: string | null;
  imageUrl: string | null;
  /** Clerk timestamps, ms since epoch. */
  createdAt: number;
  updatedAt: number;
};

export const clerkUserCreated = eventType("clerk/user.created", {
  schema: staticSchema<ClerkUserPayload>(),
});
export const clerkUserUpdated = eventType("clerk/user.updated", {
  schema: staticSchema<ClerkUserPayload>(),
});
export const clerkUserDeleted = eventType("clerk/user.deleted", {
  schema: staticSchema<{ id: string }>(),
});
