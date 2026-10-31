import { apiFetch } from "@/lib/api";
import { isCustodyEntry, type CustodyEntry } from "@/lib/custody/model";

// The server's chain of custody for one incident (its owner only).

export type ServerCustody =
  | { kind: "loaded"; entries: CustodyEntry[] }
  | { kind: "not-sent" }
  | { kind: "signed-out" }
  | { kind: "unavailable" };

export async function fetchServerCustody(
  getToken: () => Promise<string | null>,
  incidentId: string,
): Promise<ServerCustody> {
  try {
    const token = await getToken();
    if (!token) return { kind: "signed-out" };
    const response = await apiFetch(`/api/incidents/${incidentId}/custody`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 404) return { kind: "not-sent" };
    if (!response.ok) return { kind: "unavailable" };
    const body = (await response.json()) as { entries?: unknown };
    if (!Array.isArray(body.entries) || !body.entries.every(isCustodyEntry)) {
      return { kind: "unavailable" };
    }
    return { kind: "loaded", entries: body.entries };
  } catch {
    return { kind: "unavailable" };
  }
}
