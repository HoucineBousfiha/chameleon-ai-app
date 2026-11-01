import type { IncidentType } from "@/lib/incidents/model";

// What an analysis was based on, to tell whether "Update report" would
// change anything. The device records the inputs it sent (evidence,
// description, type, city, a time the person set); the report screen compares them with the
// incident now. Without a record (sent before this existed, or from
// another device) the report's own evidence list is the reference, and
// edits to the details can't be told apart, so they don't count.
// No React Native imports here (tested in Node).

export type AnalysisInputs = {
  evidence: string[];
  description: string;
  type: IncidentType | null;
  city: string | null;
  /**
   * When it happened, if the person set it. Undefined in records made
   * before "When it happened" existed: not compared.
   */
  time?: string | null;
};

export function inputsOf(incident: {
  description: string | null;
  type: IncidentType | null;
  location: { city: string | null } | null;
  occurredAt: string;
  occurredAtSource: "evidence" | "person";
  media: { id: string }[];
  voiceNote: { id: string } | null;
}): AnalysisInputs {
  return {
    evidence: [...incident.media, ...(incident.voiceNote ? [incident.voiceNote] : [])]
      .map((e) => e.id)
      .sort(),
    description: (incident.description ?? "").trim(),
    type: incident.type,
    city: incident.location?.city ?? null,
    time: incident.occurredAtSource === "person" ? incident.occurredAt : null,
  };
}

export type InputChanges = {
  added: number;
  removed: number;
  detailsEdited: boolean;
};

export function inputChanges(
  sent: AnalysisInputs | null,
  now: AnalysisInputs,
  reportEvidence: string[],
): InputChanges {
  const before = new Set(sent?.evidence ?? reportEvidence);
  const current = new Set(now.evidence);
  return {
    added: now.evidence.filter((id) => !before.has(id)).length,
    removed: [...before].filter((id) => !current.has(id)).length,
    detailsEdited:
      !!sent &&
      (sent.description !== now.description ||
        sent.type !== now.type ||
        sent.city !== now.city ||
        (sent.time !== undefined && sent.time !== now.time)),
  };
}

export const hasInputChanges = (c: InputChanges) =>
  c.added > 0 || c.removed > 0 || c.detailsEdited;

export function parseInputs(raw: string | null | undefined): AnalysisInputs | null {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<AnalysisInputs> | null;
    if (!v || !Array.isArray(v.evidence) || typeof v.description !== "string") return null;
    return {
      evidence: v.evidence.filter((id): id is string => typeof id === "string"),
      description: v.description,
      type: (v.type ?? null) as IncidentType | null,
      city: typeof v.city === "string" ? v.city : null,
      time:
        typeof v.time === "string" ? v.time : v.time === null ? null : undefined,
    };
  } catch {
    return null;
  }
}
