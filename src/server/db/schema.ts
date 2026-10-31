import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import type { AppLanguage } from "@/i18n/languages";
import type { EmergencyNumber } from "@/lib/emergency";
import type { EvidenceKind, IncidentType } from "@/lib/incidents/model";
import type {
  ActionProgress,
  ActionType,
  Claim,
  DocumentContent,
  DocumentKind,
  DocumentStatus,
  GuidanceAnswer,
  GuidanceContent,
  IncidentDocument,
  Jurisdiction,
  PlanFailure,
  PlanStage,
  PlanStatus,
  SourceRecord,
} from "@/lib/guidance/model";
import type { RegionSource } from "@/lib/region/resolve";
import type { CustodyDetail, ServerAction } from "@/lib/custody/model";
import type { KeyBackup } from "@/lib/vault/keyring";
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
    /**
     * "Report ready" emails, sent only when no notification reached a device
     * (Settings → Notifications). On unless the person turns them off.
     */
    readyEmails: boolean("ready_emails").notNull().default(true),
    /**
     * The disclaimer version the person accepted in the app, and when
     * (copied from the device at sign-in; src/lib/disclaimer.ts).
     */
    disclaimerVersion: integer("disclaimer_version"),
    disclaimerAcceptedAt: timestamp("disclaimer_accepted_at", { withTimezone: true }),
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
    /** Latest guidance plan version started (0: none yet). */
    guidanceVersion: integer("guidance_version").notNull().default(0),
    guidanceStatus: text("guidance_status").$type<PlanStatus>(),
    guidanceStage: text("guidance_stage").$type<PlanStage>(),
    guidanceFailure: text("guidance_failure").$type<PlanFailure>(),
    guidanceStatusChangedAt: timestamp("guidance_status_changed_at", {
      withTimezone: true,
    }),
    ...timestamps,
  },
  (table) => [index("incidents_user_idx").on(table.userId)],
);

export type IncidentRow = typeof incidents.$inferSelect;

/**
 * One uploaded file, stored encrypted (CHEV1) in a private ImageKit folder
 * (/evidence/<user>/<incident>/<evidence id>.chv). The server never holds
 * a key that opens it: `wrapped_key` is sealed with the person's master key,
 * which stays on their devices. `sha256_client` is the original's capture
 * fingerprint, checked after decryption during an analysis; `cipher_*` is
 * the stored file. The Gemini reference exists only during an analysis and
 * is deleted with the Gemini copy when the run ends.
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
    /** "chev1"; null only for rows uploaded before encryption. */
    encryption: text("encryption").$type<"chev1">(),
    keyId: text("key_id"),
    wrappedKey: text("wrapped_key"),
    cipherSha256: text("cipher_sha256"),
    cipherSize: integer("cipher_size"),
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

/**
 * One guidance plan (Step 6) per incident and version, built from a report
 * version. The report is never changed by it. `answers` are the person's
 * replies to the plan's questions, kept beside the plan.
 */
export const guidancePlans = pgTable(
  "guidance_plans",
  {
    /** `<incident id>:<version>`. */
    id: text("id").primaryKey(),
    incidentId: text("incident_id")
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    reportVersion: integer("report_version").notNull(),
    language: text("language").$type<AppLanguage>().notNull(),
    jurisdiction: jsonb("jurisdiction").$type<Jurisdiction>().notNull(),
    status: text("status").$type<PlanStatus>().notNull(),
    content: jsonb("content").$type<GuidanceContent>(),
    answers: jsonb("answers").$type<GuidanceAnswer[]>().notNull().default([]),
    failure: text("failure").$type<PlanFailure>(),
    model: text("model"),
    researchModel: text("research_model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    unique("guidance_plans_incident_version").on(
      table.incidentId,
      table.version,
    ),
  ],
);

export type GuidancePlanRow = typeof guidancePlans.$inferSelect;

/**
 * Where each action stands, by action type (so it survives a refreshed
 * plan). `history` keeps every change: nothing is silently rewritten.
 */
export const guidanceProgress = pgTable(
  "guidance_progress",
  {
    incidentId: text("incident_id")
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    actionType: text("action_type").$type<ActionType>().notNull(),
    status: text("status").$type<ActionProgress["status"]>().notNull(),
    markedBy: text("marked_by").$type<ActionProgress["markedBy"]>().notNull(),
    history: jsonb("history")
      .$type<ActionProgress["history"]>()
      .notNull()
      .default([]),
    ...timestamps,
  },
  (table) => [primaryKey({ columns: [table.incidentId, table.actionType] })],
);

/**
 * Researched and checked official information, per country, topic,
 * incident category and language. Holds nothing about any person: shared
 * by every incident with the same key, refreshed after 30 days.
 */
export const guidanceSources = pgTable("guidance_sources", {
  /** `<country>:<topic>:<category>:<language>`. */
  key: text("key").primaryKey(),
  status: text("status", { enum: ["ready", "failed"] }).notNull(),
  sources: jsonb("sources").$type<SourceRecord[]>().notNull().default([]),
  claims: jsonb("claims").$type<Claim[]>().notNull().default([]),
  model: text("model"),
  researchedAt: timestamp("researched_at", { withTimezone: true }),
  attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull(),
  ...timestamps,
});

/**
 * Documents prepared in the guided actions (Step 7): one per incident and
 * kind, edited in place. Never sent anywhere by the server.
 */
export const incidentDocuments = pgTable(
  "incident_documents",
  {
    /** `<incident id>:<kind>`. */
    id: text("id").primaryKey(),
    incidentId: text("incident_id")
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    kind: text("kind").$type<DocumentKind>().notNull(),
    status: text("status").$type<DocumentStatus>().notNull(),
    /** Bumped by each (re)generation request: the job's idempotency key. */
    generation: integer("generation").notNull().default(0),
    content: jsonb("content").$type<DocumentContent>(),
    failure: text("failure").$type<IncidentDocument["failure"]>(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    ...timestamps,
  },
  (table) => [index("incident_documents_incident_idx").on(table.incidentId)],
);

export type IncidentDocumentRow = typeof incidentDocuments.$inferSelect;

/**
 * Data keys the person released for one analysis run, each sealed with the
 * server's grant key (EVIDENCE_GRANT_KEY) and bound to the incident,
 * version and evidence. Deleted when the run ends (ready, failed or
 * abandoned) and swept once expired: no key outlives its analysis.
 */
export const evidenceKeyGrants = pgTable(
  "evidence_key_grants",
  {
    /** `<incident id>:<version>:<evidence id>`. */
    id: text("id").primaryKey(),
    incidentId: text("incident_id")
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    evidenceId: text("evidence_id").notNull(),
    sealedKey: text("sealed_key").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("evidence_key_grants_incident_idx").on(table.incidentId, table.version),
    index("evidence_key_grants_expiry_idx").on(table.expiresAt),
  ],
);

/**
 * A person's keyring, sealed on their device with a key derived from their
 * recovery passphrase (Argon2id). Opaque here: the passphrase never reaches
 * the server. Lets them open their evidence on a new device.
 */
export const keyBackups = pgTable("key_backups", {
  userId: text("user_id").primaryKey(),
  backup: jsonb("backup").$type<KeyBackup>().notNull(),
  ...timestamps,
});

/**
 * The server's chain of custody: what happened to each stored file (upload
 * checked, keys granted, decrypted and checked for an analysis, sent to the
 * AI, copies and keys deleted, download links issued). Each entry is hashed
 * with the one before it, per incident (src/lib/custody/model.ts); `seq`
 * is unique per incident, so concurrent writers can't fork the chain.
 * Holds fingerprints and reasons only, never content or keys.
 */
export const evidenceAccessLog = pgTable(
  "evidence_access_log",
  {
    /** `<incident id>:<seq>`. */
    id: text("id").primaryKey(),
    incidentId: text("incident_id")
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    evidenceId: text("evidence_id"),
    action: text("action").$type<ServerAction>().notNull(),
    at: timestamp("at", { withTimezone: true }).notNull(),
    detail: jsonb("detail").$type<CustodyDetail>().notNull(),
    prevHash: text("prev_hash").notNull(),
    hash: text("hash").notNull(),
  },
  (table) => [unique("evidence_access_log_seq").on(table.incidentId, table.seq)],
);

/**
 * Devices that receive push notifications (Expo push tokens, delivered
 * through APNs on iOS and Firebase Cloud Messaging on Android). One row per
 * device token; a token moves to whoever signs in on that device. The
 * language is the app's, so notifications read in it. Tokens the push
 * service reports as gone are deleted.
 */
export const pushTokens = pgTable(
  "push_tokens",
  {
    token: text("token").primaryKey(),
    userId: text("user_id").notNull(),
    platform: text("platform", { enum: ["ios", "android"] }).notNull(),
    language: text("language").$type<AppLanguage>().notNull(),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index("push_tokens_user_idx").on(table.userId)],
);

/**
 * Request counts per key and time window, for rate limits on the API
 * (src/server/rate-limit.ts). Keys are hashed: an IP address or account id
 * is never stored as such. Old windows are deleted as new ones are written.
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.key, table.windowStart] }),
    index("rate_limits_window_idx").on(table.windowStart),
  ],
);
