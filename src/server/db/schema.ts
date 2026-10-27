import { boolean, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Neon (Postgres) schema. Migrations are generated from this file into
// drizzle/ (npm run db:generate) and applied with npm run db:migrate.

/**
 * People with an account, kept in step with Clerk by webhooks (user.created,
 * user.updated, user.deleted) through Inngest. Clerk stays the source of truth
 * for identity; this table is what our own data (incidents, reports) points to.
 */
export const users = pgTable(
  "users",
  {
    /** Clerk user ID (user_…). */
    clerkUserId: text("clerk_user_id").primaryKey(),
    /** Primary email address, lower-cased. Null for accounts without one. */
    email: text("email"),
    emailVerified: boolean("email_verified").notNull().default(false),
    firstName: text("first_name"),
    lastName: text("last_name"),
    imageUrl: text("image_url"),
    /** When the account was created in Clerk. */
    clerkCreatedAt: timestamp("clerk_created_at", {
      withTimezone: true,
    }).notNull(),
    /**
     * Clerk's last-modified time for the data stored here. Webhooks can arrive
     * out of order; an update older than this is ignored.
     */
    clerkUpdatedAt: timestamp("clerk_updated_at", {
      withTimezone: true,
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("users_email_idx").on(table.email)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
