// Every app event that goes to Inngest, shared by the app (sender) and the
// server (/api/events validates against it, Inngest functions consume it).
// No React Native imports here: the server bundle uses this file too.
//
// Events are anonymous: they carry an install ID generated on the phone,
// never a name, email or account ID.

import {
  EMERGENCY_LABELS,
  normalizePhoneNumber,
  type EmergencyLabel,
} from "@/lib/emergency";
import {
  FAST_ACCESS_ACTIONS,
  FAST_ACCESS_SOURCES,
  type FastAccessAction,
  type FastAccessSource,
} from "@/lib/fast-access/links";
import {
  EVIDENCE_KINDS,
  INCIDENT_FIELDS,
  INCIDENT_TYPES,
  isEvidenceOrigin,
  type EvidenceKind,
  type EvidenceOrigin,
  type IncidentField,
  type IncidentType,
} from "@/lib/incidents/model";

export const ONBOARDING_STEPS = [
  "language",
  // Screens of earlier builds, which still send them.
  "guide",
  "world",
  "lock",
  "disclaimer",
  // The first-launch journey.
  "moment",
  "promise",
  "worries",
  "hardest",
  "history",
  "mirror",
  "home",
  "capture",
  "details",
  "analyzing",
  "report",
  "plan",
  "access",
  "review",
  "summary",
  "paid",
  "commit",
  "paywall",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

const LANGUAGES = ["en", "fr", "ar", "ary"] as const;
type Language = (typeof LANGUAGES)[number];

// "shortcut": a quick action, widget, control or tile (see fast-access/links.ts).
// "guidance": the safety block of an incident's next steps.
const EMERGENCY_SCREENS = [
  "home",
  "record",
  "shortcut",
  "guidance",
  "report",
  "update",
] as const;
export type EmergencyScreen = (typeof EMERGENCY_SCREENS)[number];

const UNLOCK_RESULTS = [
  "success",
  "cancelled",
  "failed",
  "unprotected",
] as const;
type UnlockResult = (typeof UNLOCK_RESULTS)[number];

const SIGN_IN_METHODS = ["apple", "google", "email"] as const;
type SignInMethod = (typeof SIGN_IN_METHODS)[number];

const APPEARANCES = ["system", "light", "dark"] as const;

const EMERGENCY_ENTRY_KINDS = ["service", "contact"] as const;
type EmergencyEntryKind = (typeof EMERGENCY_ENTRY_KINDS)[number];
type Appearance = (typeof APPEARANCES)[number];

type EmergencyEdit = {
  country: string | null;
  kind: EmergencyEntryKind;
  /** The service, or null for a personal contact. */
  service: EmergencyLabel | null;
};

/** Payloads by event name. Every event also gets `installId` and `sentAt` (see AppEvent). */
export type AppEventData = {
  "app/onboarding.started": { language: Language; platform: string };
  "app/onboarding.step-viewed": { step: OnboardingStep; language: Language };
  "app/onboarding.language-confirmed": {
    language: Language;
    /** The device-suggested language, to see how often people change it. */
    suggested: Language;
  };
  "app/onboarding.disclaimer-accepted": {
    disclaimerVersion: number;
    language: Language;
  };
  "app/onboarding.completed": {
    language: Language;
    disclaimerVersion: number;
    /** Time from onboarding start to completion, or null if the start wasn't recorded. */
    durationMs: number | null;
  };
  "app/settings.language-changed": { from: Language; to: Language };
  "app/settings.appearance-changed": { from: Appearance; to: Appearance };
  /** Sent right before the dialer opens. Which screen it came from. */
  "app/emergency.call-started": {
    /** "contact": one of the person's own contacts. */
    service: EmergencyLabel | "contact";
    /** Null for personal contacts: their numbers stay on the phone. */
    number: string | null;
    /** Where the strip thought the phone was (null: unknown, 112 shown). */
    country: string | null;
    screen: EmergencyScreen;
  };
  // The person's own emergency numbers (Settings). The kind of entry only:
  // never a personal contact's name or number.
  "app/emergency.number-added": EmergencyEdit & { count: number };
  "app/emergency.number-updated": EmergencyEdit;
  "app/emergency.number-deleted": EmergencyEdit & { count: number };
  "app/emergency.numbers-reordered": { country: string | null; count: number };
  "app/emergency.numbers-restored": { country: string | null };
  /** The app was opened from outside: quick action, widget, control or tile. */
  "app/fast-access.opened": {
    source: FastAccessSource;
    action: FastAccessAction;
  };
  // Incidents: metadata only. No file, no description text, no coordinates
  // ever leave the phone through these events.
  "app/incident.draft-created": {
    incidentId: string;
    firstEvidence: EvidenceKind;
  };
  "app/incident.evidence-captured": {
    incidentId: string;
    /** Inngest's idempotency key: one run per piece of evidence, however often sent. */
    evidenceId: string;
    kind: EvidenceKind;
    sizeBytes: number;
    durationMs: number | null;
    hasAudio: boolean | null;
    /** A voice note replacing the previous one. */
    replacedEvidenceId: string | null;
    /** Absent from apps before library imports: camera. */
    origin?: EvidenceOrigin;
  };
  "app/incident.updated": {
    incidentId: string;
    /** Increases with every local edit; the latest one wins. */
    revision: number;
    changed: IncidentField[];
    type: IncidentType | null;
    hasDescription: boolean;
    descriptionLength: number;
    hasLocation: boolean;
  };
  "app/incident.evidence-deleted": {
    incidentId: string;
    evidenceId: string;
    kind: EvidenceKind;
  };
  "app/incident.deleted": { incidentId: string; evidenceCount: number };
  /** Opening evidence: the outcome only, never anything biometric. */
  "app/security.evidence-unlock": { result: UnlockResult };
  /** How someone signed in; the account itself stays with Clerk. */
  "app/auth.signed-in": { method: SignInMethod; newAccount: boolean };
  "app/auth.signed-out": Record<string, never>;
};

export type AppEventName = keyof AppEventData;

export type AppEvent<N extends AppEventName = AppEventName> = {
  /** Client-generated, so retries are deduplicated by Inngest. */
  id: string;
  name: N;
  data: AppEventData[N] & { installId: string; sentAt: string };
};

const isLanguage = (v: unknown): v is Language =>
  LANGUAGES.includes(v as Language);
const isAppearance = (v: unknown): v is Appearance =>
  APPEARANCES.includes(v as Appearance);
const isEmergencyLabel = (v: unknown): v is EmergencyLabel =>
  EMERGENCY_LABELS.includes(v as EmergencyLabel);
const isCountryOrNull = (v: unknown) =>
  v === null || (typeof v === "string" && /^[A-Z]{2}$/.test(v));
const isEmergencyEdit = (d: Record<string, unknown>) =>
  isCountryOrNull(d.country) &&
  EMERGENCY_ENTRY_KINDS.includes(d.kind as EmergencyEntryKind) &&
  (d.kind === "contact" ? d.service === null : isEmergencyLabel(d.service));
const isEvidenceKind = (v: unknown): v is EvidenceKind =>
  EVIDENCE_KINDS.includes(v as EvidenceKind);
const isIncidentTypeOrNull = (v: unknown) =>
  v === null || INCIDENT_TYPES.includes(v as IncidentType);
const isFieldList = (v: unknown) =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.length <= INCIDENT_FIELDS.length &&
  v.every((f) => INCIDENT_FIELDS.includes(f as IncidentField));
const isId = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const isStep = (v: unknown): v is OnboardingStep =>
  ONBOARDING_STEPS.includes(v as OnboardingStep);
const isNonNegInt = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0;

// Runtime checks for each payload, used by /api/events: the endpoint is
// public, so nothing outside this catalog gets through.
const VALIDATORS: {
  [N in AppEventName]: (data: Record<string, unknown>) => boolean;
} = {
  "app/onboarding.started": (d) =>
    isLanguage(d.language) &&
    typeof d.platform === "string" &&
    d.platform.length <= 20,
  "app/onboarding.step-viewed": (d) => isStep(d.step) && isLanguage(d.language),
  "app/onboarding.language-confirmed": (d) =>
    isLanguage(d.language) && isLanguage(d.suggested),
  "app/onboarding.disclaimer-accepted": (d) =>
    isNonNegInt(d.disclaimerVersion) && isLanguage(d.language),
  "app/onboarding.completed": (d) =>
    isLanguage(d.language) &&
    isNonNegInt(d.disclaimerVersion) &&
    (d.durationMs === null || isNonNegInt(d.durationMs)),
  "app/settings.language-changed": (d) =>
    isLanguage(d.from) && isLanguage(d.to),
  "app/settings.appearance-changed": (d) =>
    isAppearance(d.from) && isAppearance(d.to),
  "app/emergency.call-started": (d) =>
    (d.service === "contact"
      ? d.number === null
      : isEmergencyLabel(d.service) &&
        typeof d.number === "string" &&
        normalizePhoneNumber(d.number) === d.number) &&
    isCountryOrNull(d.country) &&
    EMERGENCY_SCREENS.includes(d.screen as EmergencyScreen),
  "app/emergency.number-added": (d) =>
    isEmergencyEdit(d) && isNonNegInt(d.count),
  "app/emergency.number-updated": isEmergencyEdit,
  "app/emergency.number-deleted": (d) =>
    isEmergencyEdit(d) && isNonNegInt(d.count),
  "app/emergency.numbers-reordered": (d) =>
    isCountryOrNull(d.country) && isNonNegInt(d.count),
  "app/emergency.numbers-restored": (d) => isCountryOrNull(d.country),
  "app/fast-access.opened": (d) =>
    FAST_ACCESS_SOURCES.includes(d.source as FastAccessSource) &&
    FAST_ACCESS_ACTIONS.includes(d.action as FastAccessAction),
  "app/incident.draft-created": (d) =>
    isId(d.incidentId) && isEvidenceKind(d.firstEvidence),
  "app/incident.evidence-captured": (d) =>
    isId(d.incidentId) &&
    isId(d.evidenceId) &&
    isEvidenceKind(d.kind) &&
    isNonNegInt(d.sizeBytes) &&
    (d.durationMs === null || isNonNegInt(d.durationMs)) &&
    (d.hasAudio === null || typeof d.hasAudio === "boolean") &&
    (d.replacedEvidenceId === null || isId(d.replacedEvidenceId)) &&
    (d.origin === undefined || isEvidenceOrigin(d.origin)),
  "app/incident.updated": (d) =>
    isId(d.incidentId) &&
    isNonNegInt(d.revision) &&
    isFieldList(d.changed) &&
    isIncidentTypeOrNull(d.type) &&
    typeof d.hasDescription === "boolean" &&
    isNonNegInt(d.descriptionLength) &&
    typeof d.hasLocation === "boolean",
  "app/incident.evidence-deleted": (d) =>
    isId(d.incidentId) && isId(d.evidenceId) && isEvidenceKind(d.kind),
  "app/incident.deleted": (d) =>
    isId(d.incidentId) && isNonNegInt(d.evidenceCount),
  "app/security.evidence-unlock": (d) =>
    UNLOCK_RESULTS.includes(d.result as UnlockResult),
  "app/auth.signed-in": (d) =>
    SIGN_IN_METHODS.includes(d.method as SignInMethod) &&
    typeof d.newAccount === "boolean",
  "app/auth.signed-out": () => true,
};

const ID_PATTERN = /^[0-9a-f-]{36}$/i;

/** Validates an untrusted event from the app. Returns it typed, or null. */
export function parseAppEvent(input: unknown): AppEvent | null {
  if (typeof input !== "object" || input === null) return null;
  const { id, name, data } = input as Record<string, unknown>;
  if (typeof id !== "string" || !ID_PATTERN.test(id)) return null;
  if (typeof name !== "string" || !(name in VALIDATORS)) return null;
  if (typeof data !== "object" || data === null) return null;
  const payload = data as Record<string, unknown>;
  if (
    typeof payload.installId !== "string" ||
    !ID_PATTERN.test(payload.installId)
  )
    return null;
  if (
    typeof payload.sentAt !== "string" ||
    Number.isNaN(Date.parse(payload.sentAt))
  )
    return null;
  if (!VALIDATORS[name as AppEventName](payload)) return null;
  return input as AppEvent;
}
