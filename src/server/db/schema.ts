import {
  bigserial,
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
import type {
  EvidenceKind,
  EvidenceOrigin,
  OccurredAtSource,
  IncidentType,
} from "@/lib/incidents/model";
import type {
  ActionProgress,
  ActionType,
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
} from "@/lib/guidance/model";
import type { PushKind } from "@/lib/push/model";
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
    /** evidence / person: whether the person set occurredAt by hand. */
    occurredAtSource: text("occurred_at_source")
      .$type<OccurredAtSource>()
      .notNull()
      .default("evidence"),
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
    /** camera / library / library_undated: what capturedAt means. */
    origin: text("origin").$type<EvidenceOrigin>().notNull().default("camera"),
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
 * The in-app notification inbox (Settings → Notifications): one row per
 * notification sent, whether or not a device received it. The id is the
 * push event's, so a retried job records it once. Like the push itself it
 * holds no incident content: the kind and where it leads; the app writes
 * the text in its own language.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    kind: text("kind").$type<PushKind>().notNull(),
    incidentId: text("incident_id"),
    documentKind: text("document_kind").$type<DocumentKind>(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("notifications_user_idx").on(table.userId, table.createdAt)],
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

/**
 * Billing (PLAN.md Phase 11), one row per account. RevenueCat holds the
 * purchases; this row is our copy of what they mean, refreshed from
 * RevenueCat's REST API on every webhook and after a purchase in the app
 * (never from what the app says). The free analysis lives here too:
 * "available" → "reserved" while it runs → "consumed" once the report is
 * ready, or back to "available" if the run fails.
 */
export const billingAccounts = pgTable("billing_accounts", {
  userId: text("user_id").primaryKey(),
  trialStatus: text("trial_status", {
    enum: ["available", "reserved", "consumed"],
  })
    .notNull()
    .default("available"),
  trialIncidentId: text("trial_incident_id"),
  /** The charge (operation) holding the trial while it runs. */
  trialChargeId: text("trial_charge_id"),
  trialReservedAt: timestamp("trial_reserved_at", { withTimezone: true }),
  trialConsumedAt: timestamp("trial_consumed_at", { withTimezone: true }),
  trialReleasedAt: timestamp("trial_released_at", { withTimezone: true }),
  trialReleaseReason: text("trial_release_reason"),
  /** "weekly" | "yearly"; null without a known subscription. */
  plan: text("plan", { enum: ["weekly", "yearly"] }),
  productId: text("product_id"),
  store: text("store"),
  /** Start of the current paid period (the latest purchase or renewal). */
  periodStart: timestamp("period_start", { withTimezone: true }),
  /** When the paid entitlement ends (without a grace period). */
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  /** Billing problem: the store keeps access until then. */
  graceExpiresAt: timestamp("grace_expires_at", { withTimezone: true }),
  willRenew: boolean("will_renew").notNull().default(false),
  billingIssueAt: timestamp("billing_issue_at", { withTimezone: true }),
  refundedAt: timestamp("refunded_at", { withTimezone: true }),
  isSandbox: boolean("is_sandbox").notNull().default(false),
  managementUrl: text("management_url"),
  /** The app's language, for billing emails (sent with GET /api/billing). */
  language: text("language").$type<AppLanguage>(),
  syncedAt: timestamp("synced_at", { withTimezone: true }),
  ...timestamps,
});

export type BillingAccountRow = typeof billingAccounts.$inferSelect;

/**
 * Credits given to an account: one row per subscription allowance period
 * or bought pack. `id` is derived from what earned them
 * (`allowance:<user>:<period start>`, `topup:<store transaction>`), so the
 * same period or purchase can never be granted twice. Spent oldest-expiry
 * first; packs (no expiry) last. Only changed by the SQL functions in
 * drizzle/0013_billing_functions.sql, which also write the ledger.
 */
export const creditGrants = pgTable(
  "credit_grants",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    source: text("source", {
      enum: ["subscription", "top_up", "adjustment"],
    }).notNull(),
    amount: integer("amount").notNull(),
    remaining: integer("remaining").notNull(),
    /** e.g. `weekly:2026-10-01T00:00:00.000Z` or `yearly:…`. */
    periodKey: text("period_key"),
    productId: text("product_id"),
    transactionId: text("transaction_id"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    /** Null: doesn't expire (bought packs). */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokeReason: text("revoke_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("credit_grants_user_idx").on(table.userId, table.expiresAt),
    index("credit_grants_transaction_idx").on(table.transactionId),
  ],
);

/**
 * One paid AI operation (an analysis run), keyed by
 * `analysis:<incident>:v<version>`: reserved when it's queued, captured
 * when the report is ready, released (credits given back) if it fails.
 * Retries and duplicate requests find the same row, so nothing is
 * charged twice. `allocations` says which grants paid for it.
 */
export const creditCharges = pgTable(
  "credit_charges",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    incidentId: text("incident_id").notNull(),
    operation: text("operation", { enum: ["analysis", "update"] }).notNull(),
    funding: text("funding", { enum: ["trial", "credits"] }).notNull(),
    cost: integer("cost").notNull(),
    status: text("status", {
      enum: ["reserved", "captured", "released"],
    }).notNull(),
    allocations: jsonb("allocations")
      .$type<{ grantId: string; amount: number }[]>()
      .notNull()
      .default([]),
    releaseReason: text("release_reason"),
    /**
     * Free analysis: the email fingerprints it was taken with
     * (trial_redemptions), recorded as used when this run delivers.
     */
    fingerprints: jsonb("fingerprints").$type<string[]>().notNull().default([]),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("credit_charges_user_idx").on(table.userId, table.createdAt),
    index("credit_charges_status_idx").on(table.status, table.createdAt),
  ],
);

/**
 * Every change to a balance, append-only: grants (+), reservations (−),
 * releases (+), expiries and revocations (−), plus zero-amount entries for
 * captures and the free analysis. The sum of `amount` per account equals
 * the sum of its grants' `remaining`, so a balance can always be rebuilt
 * from here. `balance_after` is the spendable balance after the entry.
 */
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: text("user_id").notNull(),
    type: text("type", {
      enum: [
        "grant",
        "reserve",
        "capture",
        "release",
        "expire",
        "revoke",
        "trial_reserve",
        "trial_consume",
        "trial_release",
      ],
    }).notNull(),
    amount: integer("amount").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    grantId: text("grant_id"),
    chargeId: text("charge_id"),
    incidentId: text("incident_id"),
    source: text("source"),
    periodKey: text("period_key"),
    reference: text("reference"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("credit_ledger_user_idx").on(table.userId, table.id)],
);

export type CreditLedgerRow = typeof creditLedger.$inferSelect;

/**
 * RevenueCat webhook deliveries, by RevenueCat's event id: a retried
 * delivery is recognised and processed once. The payload is kept without
 * prices or subscriber attributes (src/server/billing/webhook.ts).
 */
export const billingEvents = pgTable(
  "billing_events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id"),
    type: text("type").notNull(),
    productId: text("product_id"),
    transactionId: text("transaction_id"),
    environment: text("environment"),
    eventAt: timestamp("event_at", { withTimezone: true }),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status", {
      enum: ["received", "processed", "ignored", "failed"],
    })
      .notNull()
      .default("received"),
    outcome: text("outcome"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("billing_events_user_idx").on(table.userId, table.createdAt)],
);

/**
 * The free analysis, per email address: one row per keyed fingerprint of a
 * verified address (src/server/billing/email-identity.ts), never the
 * address itself. "reserved" while that run is going, "consumed" once it
 * delivered its report. Consumed rows outlive the account (its id is
 * removed): a new account with the same address gets no second free
 * analysis. Written only by the billing SQL functions.
 */
export const trialRedemptions = pgTable(
  "trial_redemptions",
  {
    fingerprint: text("fingerprint").primaryKey(),
    /** Null once the account that used it was deleted. */
    userId: text("user_id"),
    status: text("status", { enum: ["reserved", "consumed"] }).notNull(),
    chargeId: text("charge_id"),
    incidentId: text("incident_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
  (table) => [index("trial_redemptions_user_idx").on(table.userId)],
);
