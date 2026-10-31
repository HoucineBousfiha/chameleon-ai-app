import { apiFetch } from "@/lib/api";
import { deleteAllIncidents } from "@/lib/incidents/repository";

// Deletes the signed-in person's account (Clerk + our database, done by the
// server in an Inngest job), then signs out on this phone. Incidents on the
// phone are erased only if the person chose to.

export type DeleteAccountResult = "deleted" | "signed-out" | "failed";

export async function deleteMyAccount({
  getToken,
  signOut,
  eraseLocalIncidents,
}: {
  getToken: () => Promise<string | null>;
  signOut: () => Promise<unknown>;
  eraseLocalIncidents: boolean;
}): Promise<DeleteAccountResult> {
  const token = await getToken();
  if (!token) return "signed-out";

  let response: Response;
  try {
    response = await apiFetch("/api/account/delete", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return "failed";
  }
  // Includes 401: the token was just issued, so a rejection means the server
  // couldn't check it. Say so, never close the sheet as if it worked.
  if (!response.ok) return "failed";

  // The server has the request (it completes even if the app closes now).
  if (eraseLocalIncidents) await deleteAllIncidents();
  await signOut();
  return "deleted";
}
