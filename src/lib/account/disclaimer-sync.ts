import { apiFetch } from "@/lib/api";
import { disclaimerAcceptance } from "@/lib/launch/launch-flow";
import { preferences } from "@/lib/storage";

// The disclaimer is accepted on the device, before any account exists. At
// sign-in it's copied to the account (src/server/routes/api/account/disclaimer.ts),
// once per account and version; a failed copy is tried again at the next
// launch or sign-in.

const SYNCED_KEY = "disclaimer.syncedFor";

export async function syncDisclaimerAcceptance(
  getToken: () => Promise<string | null>,
  userId: string,
): Promise<void> {
  const acceptance = disclaimerAcceptance();
  if (!acceptance) return;
  const key = `${userId}:${acceptance.version}`;
  if (preferences.get(SYNCED_KEY) === key) return;
  const token = await getToken();
  if (!token) return;
  try {
    const response = await apiFetch("/api/account/disclaimer", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(acceptance),
    });
    if (response.ok) preferences.set(SYNCED_KEY, key);
  } catch {
    // Offline: next launch or sign-in.
  }
}
