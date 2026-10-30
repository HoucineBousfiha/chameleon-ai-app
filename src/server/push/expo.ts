import type { ExpoMessage } from "@/server/push/messages";

// The Expo push service, over HTTPS (no SDK to bundle). It delivers through
// APNs (iOS) and Firebase Cloud Messaging (Android) with the credentials
// stored in the EAS project. EXPO_ACCESS_TOKEN is sent when set ("enhanced
// push security" in the Expo dashboard: only our server can send).
//
// Two stages: sending returns a ticket per message; later, receipts say
// whether Apple or Google accepted it. "DeviceNotRegistered" at either
// stage means the token is dead: it's deleted.

const SEND_URL = "https://exp.host/--/api/v2/push/send";
const RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";
const CHUNK = 100;
const TIMEOUT_MS = 15_000;

export type Ticket =
  | { status: "ok"; id: string }
  | { status: "error"; message?: string; details?: { error?: string } };

export type Receipt =
  | { status: "ok" }
  | { status: "error"; message?: string; details?: { error?: string } };

function headers() {
  const token = process.env.EXPO_ACCESS_TOKEN?.trim();
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export type PushTransport = {
  send(messages: ExpoMessage[]): Promise<Ticket[]>;
  receipts(ids: string[]): Promise<Record<string, Receipt>>;
};

export const expoTransport: PushTransport = {
  async send(messages) {
    const tickets: Ticket[] = [];
    for (let i = 0; i < messages.length; i += CHUNK) {
      const response = await fetch(SEND_URL, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(messages.slice(i, i + CHUNK)),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      // Rate limit or outage: Inngest retries the step.
      if (!response.ok) throw new Error(`Expo push ${response.status}`);
      const body = (await response.json()) as { data?: Ticket[] };
      tickets.push(...(body.data ?? []));
    }
    return tickets;
  },

  async receipts(ids) {
    const out: Record<string, Receipt> = {};
    for (let i = 0; i < ids.length; i += 300) {
      const response = await fetch(RECEIPTS_URL, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ ids: ids.slice(i, i + 300) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Expo receipts ${response.status}`);
      const body = (await response.json()) as { data?: Record<string, Receipt> };
      Object.assign(out, body.data ?? {});
    }
    return out;
  },
};
