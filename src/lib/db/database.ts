import { openDatabaseSync } from "expo-sqlite";

// The on-device database: incidents and their evidence, available offline
// and without an account (PLAN.md Phase 5). Evidence files live in the app's
// document directory; rows store paths relative to it, because the absolute
// container path changes across app updates on iOS.

export const db = openDatabaseSync("chameleon.db");

// Each entry upgrades the schema by one version. Append, never edit.
const MIGRATIONS: string[] = [
  `
  CREATE TABLE incidents (
    id TEXT PRIMARY KEY NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    type TEXT,
    title TEXT,
    occurred_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE evidence_items (
    id TEXT PRIMARY KEY NOT NULL,
    incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('video', 'photo')),
    path TEXT NOT NULL,
    mime TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    duration_ms INTEGER,
    width INTEGER,
    height INTEGER,
    has_audio INTEGER,
    sha256 TEXT NOT NULL,
    captured_at TEXT NOT NULL,
    upload_status TEXT NOT NULL DEFAULT 'local'
  );
  CREATE INDEX evidence_items_incident ON evidence_items (incident_id);
  CREATE INDEX incidents_updated ON incidents (updated_at DESC);
  `,
  // v2: draft details (type, description, location), a revision counter for
  // ordering edits, and voice notes as evidence (with their waveform).
  // SQLite can't change a CHECK constraint, so evidence_items is rebuilt.
  `
  ALTER TABLE incidents ADD COLUMN description TEXT;
  ALTER TABLE incidents ADD COLUMN latitude REAL;
  ALTER TABLE incidents ADD COLUMN longitude REAL;
  ALTER TABLE incidents ADD COLUMN location_accuracy_m REAL;
  ALTER TABLE incidents ADD COLUMN address TEXT;
  ALTER TABLE incidents ADD COLUMN city TEXT;
  ALTER TABLE incidents ADD COLUMN located_at TEXT;
  ALTER TABLE incidents ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE evidence_items_v2 (
    id TEXT PRIMARY KEY NOT NULL,
    incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('video', 'photo', 'voice')),
    path TEXT NOT NULL,
    mime TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    duration_ms INTEGER,
    width INTEGER,
    height INTEGER,
    has_audio INTEGER,
    waveform TEXT,
    sha256 TEXT NOT NULL,
    captured_at TEXT NOT NULL,
    upload_status TEXT NOT NULL DEFAULT 'local'
  );
  INSERT INTO evidence_items_v2
    (id, incident_id, kind, path, mime, size_bytes, duration_ms, width, height,
     has_audio, sha256, captured_at, upload_status)
  SELECT id, incident_id, kind, path, mime, size_bytes, duration_ms, width,
         height, has_audio, sha256, captured_at, upload_status
    FROM evidence_items;
  DROP TABLE evidence_items;
  ALTER TABLE evidence_items_v2 RENAME TO evidence_items;
  CREATE INDEX evidence_items_incident ON evidence_items (incident_id);
  `,
  // v3: when the person asked for an AI analysis (signed in, request accepted
  // by the server). Null: not requested yet.
  `
  ALTER TABLE incidents ADD COLUMN analysis_requested_at TEXT;
  `,
  // v4: evidence encrypted at rest (CHEV1, src/lib/vault). encryption is
  // null for a file saved before encryption (migrated at launch); key_id and
  // wrapped_key say which master key seals the file's own key; cipher_* is
  // the stored, encrypted file (what's uploaded). sha256 and size_bytes stay
  // the original's: the capture fingerprint.
  `
  ALTER TABLE evidence_items ADD COLUMN encryption TEXT;
  ALTER TABLE evidence_items ADD COLUMN key_id TEXT;
  ALTER TABLE evidence_items ADD COLUMN wrapped_key TEXT;
  ALTER TABLE evidence_items ADD COLUMN cipher_sha256 TEXT;
  ALTER TABLE evidence_items ADD COLUMN cipher_size INTEGER;
  `,
  // v5: the device's chain of custody (what happened to each piece of
  // evidence on this device, each entry hashed with the one before it, per
  // incident) and analyses waiting for a connection or for Wi-Fi.
  `
  CREATE TABLE custody_events (
    id TEXT PRIMARY KEY NOT NULL,
    incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    evidence_id TEXT,
    action TEXT NOT NULL,
    at TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '{}',
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL,
    UNIQUE (incident_id, seq)
  );
  CREATE TABLE pending_analyses (
    incident_id TEXT PRIMARY KEY NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    language TEXT NOT NULL,
    reason TEXT NOT NULL,
    requested_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT,
    last_error TEXT
  );
  `,
  // The AI credits shown when a queued analysis was asked for: sent with it
  // later, so the server never charges more than the person saw.
  `
  ALTER TABLE pending_analyses ADD COLUMN expected_cost INTEGER;
  `,
  // Evidence added from the photo library (src/lib/incidents/model.ts,
  // EVIDENCE_ORIGINS): everything before was recorded in the app.
  `
  ALTER TABLE evidence_items ADD COLUMN origin TEXT NOT NULL DEFAULT 'camera';
  `,
  // Who set the incident's start time (src/lib/incidents/model.ts,
  // OCCURRED_AT_SOURCES): before, always the evidence.
  `
  ALTER TABLE incidents ADD COLUMN occurred_at_source TEXT NOT NULL DEFAULT 'evidence';
  `,
];

function migrate() {
  db.execSync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const current =
    db.getFirstSync<{ user_version: number }>("PRAGMA user_version")
      ?.user_version ?? 0;
  for (let version = current; version < MIGRATIONS.length; version++) {
    db.withTransactionSync(() => {
      db.execSync(MIGRATIONS[version]);
      db.execSync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

migrate();
