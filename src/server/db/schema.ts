import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import type { EmergencyNumber } from "@/lib/emergency";
import type { RegionSource } from "@/lib/region/resolve";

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

/**
 * Emergency numbers researched on the web, one row per country (countries in
 * REVIEWED_EMERGENCY_NUMBERS never get a row). Written only by the Inngest
 * research function; read by /api/region.
 */
export const emergencyNumbers = pgTable("emergency_numbers", {
  /** ISO 3166-1 alpha-2. */
  countryCode: text("country_code").primaryKey(),
  /** "ready": numbers usable. "failed": last research gave nothing usable. */
  status: text("status", { enum: ["ready", "failed"] }).notNull(),
  /** Numbers both searches agreed on. Kept from the last success on failure. */
  numbers: jsonb("numbers").$type<EmergencyNumber[]>().notNull().default([]),
  /** Pages the searches cited. */
  sources: jsonb("sources").$type<string[]>().notNull().default([]),
  model: text("model"),
  /** Last successful research; null if it never succeeded. */
  researchedAt: timestamp("researched_at", { withTimezone: true }),
  /** Last research attempt, successful or not. */
  attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull(),
  failureReason: text("failure_reason"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type EmergencyNumbersRow = typeof emergencyNumbers.$inferSelect;

/**
 * Where each install is, at country level only (no IP address, no
 * coordinates). Keyed by the anonymous install ID the app already uses for
 * events. Groundwork for country-aware features.
 */
export const installRegions = pgTable(
  "install_regions",
  {
    installId: text("install_id").primaryKey(),
    countryCode: text("country_code").notNull(),
    /** Which signal decided the country. */
    source: text("source").$type<RegionSource>().notNull(),
    /** Country of the connection, kept to spot VPNs or travel. */
    ipCountryCode: text("ip_country_code"),
    detectedAt: timestamp("detected_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("install_regions_country_idx").on(table.countryCode)],
);
