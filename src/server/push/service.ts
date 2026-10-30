import { isAppLanguage } from "@/i18n/languages";
import {
  EXPO_PUSH_TOKEN,
  type PushKind,
  type PushTarget,
} from "@/lib/push/model";
import type { ServiceResult } from "@/server/incidents/service";
import type { IncidentStore } from "@/server/incidents/store";
import type { PushTransport, Receipt, Ticket } from "@/server/push/expo";
import { buildMessages } from "@/server/push/messages";

// Push notifications, apart from HTTP and Inngest so they're tested:
// registering a device, sending to a person's devices, and cleaning up
// tokens the push service says are gone.

export type PushDeps = {
  store: IncidentStore;
  transport: PushTransport;
  now(): Date;
};

const invalid = { status: 400 as const, body: { error: "Invalid request" } };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** POST /api/push/tokens: this device receives this person's notifications. */
export async function registerPushToken(
  deps: Pick<PushDeps, "store">,
  userId: string,
  body: unknown,
): Promise<ServiceResult<{ registered: true }>> {
  const b = isObject(body) ? body : {};
  if (
    typeof b.token !== "string" ||
    !EXPO_PUSH_TOKEN.test(b.token) ||
    (b.platform !== "ios" && b.platform !== "android") ||
    !isAppLanguage(b.language)
  ) {
    return invalid;
  }
  await deps.store.savePushToken({
    token: b.token,
    userId,
    platform: b.platform,
    language: b.language,
  });
  return { status: 200, body: { registered: true } };
}

/** DELETE /api/push/tokens: sign-out, or notifications turned off. */
export async function unregisterPushToken(
  deps: Pick<PushDeps, "store">,
  userId: string,
  body: unknown,
): Promise<ServiceResult<null>> {
  const b = isObject(body) ? body : {};
  if (typeof b.token !== "string" || !EXPO_PUSH_TOKEN.test(b.token)) return invalid;
  // Only this person's own token: nobody can switch off someone else's.
  await deps.store.deletePushToken(b.token, userId);
  return { status: 204, body: null };
}

const gone = (r: Ticket | Receipt) =>
  r.status === "error" && r.details?.error === "DeviceNotRegistered";

export type SendResult = {
  sent: number;
  /** Ticket id → token, to check receipts later. */
  receipts: Record<string, string>;
  removed: number;
};

/** Sends one notification to every device of a person (except one). */
export async function notifyUser(
  deps: PushDeps,
  request: {
    userId: string;
    kind: PushKind;
    target: PushTarget;
    /** The device that caused it (e.g. it changed the passphrase). */
    exceptToken?: string | null;
  },
): Promise<SendResult> {
  const tokens = (await deps.store.listPushTokens(request.userId)).filter(
    (t) => t.token !== request.exceptToken,
  );
  if (tokens.length === 0) return { sent: 0, receipts: {}, removed: 0 };
  const messages = buildMessages(tokens, request.kind, request.target);
  const tickets = await deps.transport.send(messages);
  const dead: string[] = [];
  const receipts: Record<string, string> = {};
  tickets.forEach((ticket, i) => {
    const token = messages[i]?.to;
    if (!token) return;
    if (ticket.status === "ok") receipts[ticket.id] = token;
    else if (gone(ticket)) dead.push(token);
  });
  await deps.store.deletePushTokens(dead);
  await deps.store.markPushSent(Object.values(receipts), deps.now().toISOString());
  return { sent: Object.keys(receipts).length, receipts, removed: dead.length };
}

/** Later: tokens Apple or Google rejected are deleted. */
export async function checkReceipts(
  deps: PushDeps,
  receipts: Record<string, string>,
): Promise<number> {
  const ids = Object.keys(receipts);
  if (ids.length === 0) return 0;
  const results = await deps.transport.receipts(ids);
  const dead = Object.entries(results)
    .filter(([, r]) => gone(r))
    .map(([id]) => receipts[id])
    .filter((t): t is string => !!t);
  await deps.store.deletePushTokens(dead);
  return dead.length;
}
