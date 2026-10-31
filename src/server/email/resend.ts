import { serverEnv } from "@/server/env";

// Resend over REST (server only): the key never reaches the app. The sender
// comes from RESEND_FROM; until a domain is verified in Resend, only
// "onboarding@resend.dev" works, and only to the Resend account's address.

const API = "https://api.resend.com/emails";
const TIMEOUT_MS = 30_000;
const DEFAULT_FROM = "Chameleon AI <onboarding@resend.dev>";

export type OutgoingEmail = {
  to: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  attachments?: { filename: string; content: string }[];
  /** Same key, same email: a retried request isn't sent twice. */
  idempotencyKey?: string;
};

export class EmailError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "EmailError";
  }
}

/**
 * The status of a refusal that won't change on retry (unverified sender, bad
 * address), or null. Rate limits (429), outages and timeouts are retried.
 */
export function permanentRefusal(error: unknown): number | null {
  return error instanceof EmailError && error.status >= 400 && error.status < 500 && error.status !== 429
    ? error.status
    : null;
}

export async function sendEmail(email: OutgoingEmail): Promise<{ id: string }> {
  const response = await fetch(API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serverEnv("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
      ...(email.idempotencyKey
        ? { "Idempotency-Key": email.idempotencyKey }
        : {}),
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM?.trim() || DEFAULT_FROM,
      to: [email.to],
      ...(email.replyTo ? { reply_to: email.replyTo } : {}),
      subject: email.subject,
      html: email.html,
      text: email.text,
      attachments: email.attachments,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await response.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
  };
  if (!response.ok || !body.id) {
    // The error name only (e.g. validation_error): messages can echo input.
    throw new EmailError(
      `Resend ${response.status} ${body.name ?? ""}`.trim(),
      response.status,
    );
  }
  return { id: body.id };
}
