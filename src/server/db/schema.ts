import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import type { AppLanguage } from "@/i18n/languages";
import type { EmergencyNumber } from "@/lib/emergency";
import type { EvidenceKind, IncidentType } from "@/lib/incidents/model";
import type { RegionSource } from "@/lib/region/resolve";
import type {
  AnalysisFailure,
  FollowUpAnswer,
  RegionStatus,
  ReportContent,
  ServerIncidentStatus,
} from "@/lib/reports/model";
import type { AnalysisOutput } from "@/server/analysis/validate";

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

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
};

/**
 * An incident the person sent for analysis (the phone keeps the original
 * draft). Its id is the phone's incident id; `user_id` is the Clerk user,
 * not a foreign key, because the users row arrives by webhook and may lag.
 * The region is frozen at first submission so a report never changes
 * country because the person travelled or the detection changed later.
 */
export const incidents = pgTable(
  "incidents",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    /** The person's pick: a hint the analysis may disagree with. */
    type: text("type").$type<IncidentType>(),
    /** The person's own words, as typed. Never rewritten by the AI. */
    description: text("description"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    city: text("city"),
    /** Report language: the app language at the last submission. */
    language: text("language").$type<AppLanguage>().notNull(),
    regionCountry: text("region_country"),
    regionSource: text("region_source").$type<RegionSource>(),
    regionStatus: text("region_status").$type<RegionStatus>().notNull(),
    status: text("status").$type<ServerIncidentStatus>().notNull(),
    /** Latest analysis version started (0: none yet). */
    analysisVersion: integer("analysis_version").notNull().default(0),
    failure: text("failure").$type<AnalysisFailure>(),
    statusChangedAt: timestamp("status_changed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ...timestamps,
  },
  (table) => [index("incidents_user_idx").on(table.userId)],
);

export type IncidentRow = typeof incidents.$inferSelect;

/**
 * One uploaded file. The original stays private in ImageKit
 * (/evidence/<user>/<incident>/<evidence id>.<ext>), untransformed. The
 * Gemini file reference is cached so a file is sent to Gemini once per 48 h.
 */
export const evidenceItems = pgTable(
  "evidence_items",
  {
    id: text("id").primaryKey(),
    incidentId: text("incident_id")
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    kind: text("kind").$type<EvidenceKind>().notNull(),
    mime: text("mime").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    durationMs: integer("duration_ms"),
    width: integer("width"),
    height: integer("height"),
    hasAudio: boolean("has_audio"),
    sha256Client: text("sha256_client").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    /** pending: waiting for the phone. verified: stored file checked. */
    uploadStatus: text("upload_status", { enum: ["pending", "verified"] })
      .notNull()
      .default("pending"),
    imagekitFileId: text("imagekit_file_id"),
    imagekitPath: text("imagekit_path"),
    geminiFileName: text("gemini_file_name"),
    geminiFileUri: text("gemini_file_uri"),
    geminiMimeType: text("gemini_mime_type"),
    geminiExpiresAt: timestamp("gemini_expires_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index("evidence_items_incident_idx").on(table.incidentId)],
);

export type EvidenceRow = typeof evidenceItems.$inferSelect;

/** One run of the AI over an incident: inputs used, validated output, cost. */
export const analyses = pgTable(
  "analyses",
  {
    /** `<incident id>:<version>`: one row per run, whatever retries happen. */
    id: text("id").primaryKey(),
    incidentId: text("incident_id")
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    status: text("status", {
      enum: ["queued", "processing", "completed", "failed"],
    }).notNull(),
    model: text("model"),
    transcribeModel: text("transcribe_model"),
    /** The validated model output (never the raw response). */
    output: jsonb("output").$type<AnalysisOutput>(),
    failure: text("failure").$type<AnalysisFailure>(),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    unique("analyses_incident_version").on(table.incidentId, table.version),
  ],
);

export type AnalysisRow = typeof analyses.$inferSelect;

/**
 * The report built from an analysis. `content` is generated; `answers` is
 * what the person added afterwards, kept apart so neither overwrites the
 * other.
 */
export const reports = pgTable(
  "reports",
  {
    /** Same id as its analysis: one report per run. */
    id: text("id").primaryKey(),
    incidentId: text("incident_id")
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    analysisId: text("analysis_id")
      .notNull()
      .references(() => analyses.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    language: text("language").$type<AppLanguage>().notNull(),
    content: jsonb("content").$type<ReportContent>().notNull(),
    answers: jsonb("answers").$type<FollowUpAnswer[]>().notNull().default([]),
    ...timestamps,
  },
  (table) => [
    unique("reports_incident_version").on(table.incidentId, table.version),
  ],
);

export type ReportRow = typeof reports.$inferSelect;

/**
 * Reports emailed by their owner (Resend). Kept to limit how many a person
 * can send per day, so the feature can't be used to spam. The recipient's
 * address isn't stored: only whether it was the person's own address and
 * the recipient's domain.
 */
export const reportEmails = pgTable(
  "report_emails",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    incidentId: text("incident_id")
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    reportVersion: integer("report_version").notNull(),
    toSelf: boolean("to_self").notNull(),
    recipientDomain: text("recipient_domain").notNull(),
    providerId: text("provider_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("report_emails_user_idx").on(table.userId, table.createdAt),
  ],
);
